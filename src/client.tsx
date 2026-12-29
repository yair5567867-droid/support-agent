import { useAgentChat } from "@cloudflare/ai-chat/react";
import { useAgent } from "agents/react";
import { useEffect, useRef, useState } from "react";
import "./styles.css";

function useSessionId() {
	const [id] = useState(() => {
		const existing = localStorage.getItem("support-session");
		if (existing) return existing;
		const fresh = crypto.randomUUID();
		localStorage.setItem("support-session", fresh);
		return fresh;
	});
	return id;
}

const TOOL_LABELS: Record<string, string> = {
	"tool-searchKnowledgeBase": "Searching the knowledge base",
	"tool-createTicket": "Creating a ticket",
	"tool-escalateToHuman": "Escalating to a human",
};

function ToolBadge({ type, state }: { type: string; state?: string }) {
	const label = TOOL_LABELS[type] ?? type.replace(/^tool-/, "");
	const done = state === "output-available";
	return (
		<div className={`tool ${done ? "tool-done" : "tool-running"}`}>
			<span className="dot" />
			{label}
			{done ? "" : "…"}
		</div>
	);
}

export default function App() {
	const sessionId = useSessionId();
	const agent = useAgent({ agent: "SupportAgent", name: sessionId });
	const { messages, sendMessage, status, clearHistory } = useAgentChat({ agent });
	const [input, setInput] = useState("");
	const bottomRef = useRef<HTMLDivElement>(null);

	const busy = status === "streaming" || status === "submitted";

	useEffect(() => {
		bottomRef.current?.scrollIntoView({ behavior: "smooth" });
	}, [messages]);

	function submit(e: React.FormEvent) {
		e.preventDefault();
		const text = input.trim();
		if (!text || busy) return;
		sendMessage({ text });
		setInput("");
	}

	return (
		<div className="app">
			<header>
				<div>
					<h1>Customer Support</h1>
					<p className="sub">AI assistant · replies in your language</p>
				</div>
				<button
					className="ghost"
					onClick={() => clearHistory()}
					title="Start a new conversation"
				>
					New chat
				</button>
			</header>

			<main>
				{messages.length === 0 && (
					<div className="empty">
						<p>Hi! Ask about shipping, returns, payments, or your account.</p>
						<div className="suggestions">
							{[
								"How long does shipping take?",
								"My item arrived damaged",
								"How do I cancel my subscription?",
							].map((s) => (
								<button key={s} className="chip" onClick={() => sendMessage({ text: s })}>
									{s}
								</button>
							))}
						</div>
					</div>
				)}

				{messages.map((message) => (
					<div key={message.id} className={`row ${message.role}`}>
						<div className="bubble">
							{message.parts.map((part, i) => {
								if (part.type === "text") {
									return (
										<p key={i} className="text">
											{part.text}
										</p>
									);
								}
								if (part.type.startsWith("tool-")) {
									return (
										<ToolBadge
											key={i}
											type={part.type}
											state={"state" in part ? String(part.state) : undefined}
										/>
									);
								}
								return null;
							})}
						</div>
					</div>
				))}
				<div ref={bottomRef} />
			</main>

			<form onSubmit={submit}>
				<input
					value={input}
					onChange={(e) => setInput(e.target.value)}
					placeholder={busy ? "Assistant is replying…" : "Type your message…"}
					disabled={busy}
				/>
				<button type="submit" disabled={busy || !input.trim()}>
					Send
				</button>
			</form>
		</div>
	);
}
