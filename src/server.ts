import { AIChatAgent } from "@cloudflare/ai-chat";
import { routeAgentRequest } from "agents";
import { createAI } from "agents/models/ai-sdk";
import {
	convertToModelMessages,
	pruneMessages,
	stepCountIs,
	streamText,
	tool,
} from "ai";
import { z } from "zod";
import { search } from "./knowledge-base";

export interface Env {
	AI: Ai;
	SupportAgent: DurableObjectNamespace;
}

const MODEL = "@cf/zai-org/glm-4.7-flash";

const SYSTEM_PROMPT = `You are the customer support assistant for an online store.

Rules:
- Always call searchKnowledgeBase before answering a question about shipping, returns, payments, accounts, or subscriptions. Answer only from what it returns.
- If the knowledge base has no answer, say so plainly and offer to create a ticket. Never invent policy, prices, dates, or order details.
- Never ask for or accept full card numbers, passwords, or government IDs. If a customer shares one, tell them to remove it.
- Keep replies short and concrete: 1-3 sentences, then the next step.
- Use createTicket when the customer wants a human follow-up, reports a damaged or missing item, or is clearly frustrated. Confirm the email address before creating the ticket.
- Use escalateToHuman only when the customer explicitly asks for a person.
- Reply in the language the customer writes in.`;

export class SupportAgent extends AIChatAgent<Env> {
	maxPersistedMessages = 200;

	async onStart() {
		this.sql`CREATE TABLE IF NOT EXISTS tickets (
			id TEXT PRIMARY KEY,
			created_at TEXT NOT NULL,
			subject TEXT NOT NULL,
			details TEXT NOT NULL,
			email TEXT,
			priority TEXT NOT NULL DEFAULT 'normal',
			status TEXT NOT NULL DEFAULT 'open'
		)`;
	}

	async onChatMessage() {
		const ai = createAI({ binding: this.env.AI });

		const result = streamText({
			model: ai(MODEL),
			system: SYSTEM_PROMPT,
			messages: pruneMessages({
				messages: await convertToModelMessages(this.messages),
				toolCalls: "before-last-2-messages",
			}),
			tools: {
				searchKnowledgeBase: tool({
					description:
						"Search the support knowledge base. Call this before answering any policy question.",
					inputSchema: z.object({
						query: z
							.string()
							.describe("Keywords from the customer's question, e.g. 'refund damaged item'"),
					}),
					execute: async ({ query }) => {
						const articles = search(query);
						if (articles.length === 0) {
							return { found: false, articles: [] };
						}
						return {
							found: true,
							articles: articles.map((a) => ({
								title: a.title,
								body: a.body,
							})),
						};
					},
				}),

				createTicket: tool({
					description:
						"Create a support ticket so a human can follow up. Use for damaged or missing items, or when the customer wants a follow-up.",
					inputSchema: z.object({
						subject: z.string().describe("One-line summary of the issue"),
						details: z.string().describe("What the customer reported, in their own words"),
						email: z.string().email().describe("Customer email for the follow-up"),
						priority: z
							.enum(["low", "normal", "high"])
							.describe("high for damaged, missing, or charged-but-not-delivered"),
					}),
					execute: async ({ subject, details, email, priority }) => {
						const id = `TKT-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
						this.sql`INSERT INTO tickets (id, created_at, subject, details, email, priority)
							VALUES (${id}, ${new Date().toISOString()}, ${subject}, ${details}, ${email}, ${priority})`;
						return {
							ticketId: id,
							status: "open",
							message: `Ticket ${id} created. A human replies within one business day.`,
						};
					},
				}),

				escalateToHuman: tool({
					description:
						"Hand the conversation to a human agent. Only call when the customer explicitly asks for a person.",
					inputSchema: z.object({
						reason: z.string().describe("Why the customer wants a human"),
					}),
					execute: async ({ reason }) => {
						const id = `ESC-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
						this.sql`INSERT INTO tickets (id, created_at, subject, details, email, priority)
							VALUES (${id}, ${new Date().toISOString()}, ${"Escalation requested"}, ${reason}, ${null}, ${"high"})`;
						return {
							escalationId: id,
							message:
								"Escalation logged. Human support is available Mon-Fri 09:00-18:00 UTC.",
						};
					},
				}),
			},
			stopWhen: stepCountIs(8),
		});

		return result.toUIMessageStreamResponse();
	}

	async listTickets() {
		return this.sql`SELECT id, created_at, subject, priority, status FROM tickets ORDER BY created_at DESC LIMIT 50`;
	}
}

export default {
	async fetch(request: Request, env: Env): Promise<Response> {
		return (
			(await routeAgentRequest(request, env)) ??
			new Response("Not found", { status: 404 })
		);
	},
} satisfies ExportedHandler<Env>;
