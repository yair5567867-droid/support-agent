export interface Article {
	id: string;
	title: string;
	body: string;
	tags: string[];
}

export const ARTICLES: Article[] = [
	{
		id: "kb-shipping-times",
		title: "Shipping times and tracking",
		body: "Standard shipping takes 3-5 business days. Express shipping takes 1-2 business days. A tracking number is emailed as soon as the parcel leaves our warehouse. Tracking can take up to 24 hours to show movement.",
		tags: ["shipping", "delivery", "tracking", "parcel", "order"],
	},
	{
		id: "kb-returns",
		title: "Returns and refunds",
		body: "Items can be returned within 30 days of delivery if unused and in original packaging. Start a return from the order page. Refunds are issued to the original payment method within 5-10 business days after we receive the item. Return shipping is free for defective items, otherwise it is paid by the customer.",
		tags: ["return", "refund", "exchange", "money back", "damaged"],
	},
	{
		id: "kb-payment-methods",
		title: "Accepted payment methods",
		body: "We accept Visa, Mastercard, American Express, PayPal, Apple Pay, and Google Pay. We do not accept bank transfers or cash on delivery. All prices are charged in USD.",
		tags: ["payment", "card", "paypal", "billing", "invoice"],
	},
	{
		id: "kb-password-reset",
		title: "Resetting your password",
		body: "Use the 'Forgot password' link on the sign-in page and enter your email. The reset link expires after 60 minutes. If the email does not arrive, check spam and make sure you are using the address you signed up with.",
		tags: ["password", "login", "sign in", "account", "reset", "locked out"],
	},
	{
		id: "kb-cancel-subscription",
		title: "Cancelling a subscription",
		body: "Subscriptions can be cancelled at any time from Account > Billing > Subscription. Access continues until the end of the current billing period. We do not pro-rate partial months.",
		tags: ["cancel", "subscription", "plan", "billing", "membership"],
	},
	{
		id: "kb-contact-hours",
		title: "Support hours",
		body: "Human support is available Monday to Friday, 09:00-18:00 UTC. Outside those hours this assistant can still create a ticket and a human will follow up on the next business day.",
		tags: ["hours", "human", "agent", "contact", "phone", "open"],
	},
];

export function search(query: string, limit = 3): Article[] {
	const terms = query
		.toLowerCase()
		.split(/[^a-z0-9]+/)
		.filter((t) => t.length > 2);

	if (terms.length === 0) return [];

	const scored = ARTICLES.map((article) => {
		const haystack = `${article.title} ${article.body} ${article.tags.join(" ")}`.toLowerCase();
		let score = 0;
		for (const term of terms) {
			if (article.tags.some((tag) => tag.includes(term))) score += 3;
			if (article.title.toLowerCase().includes(term)) score += 2;
			if (haystack.includes(term)) score += 1;
		}
		return { article, score };
	})
		.filter((entry) => entry.score > 0)
		.sort((a, b) => b.score - a.score)
		.slice(0, limit);

	return scored.map((entry) => entry.article);
}
