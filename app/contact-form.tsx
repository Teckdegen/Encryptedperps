"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

type Errors = {
  name?: string;
  email?: string;
  message?: string;
};

function validate(name: string, email: string, message: string): Errors {
  const next: Errors = {};
  if (!name.trim()) next.name = "Enter your name.";
  else if (name.trim().length < 2) next.name = "Use at least two characters.";
  if (!email.trim()) next.email = "Enter an email address.";
  else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) next.email = "That email does not look valid.";
  if (!message.trim()) next.message = "Write a short message.";
  else if (message.trim().length < 10) next.message = "Add a little more detail (at least 10 characters).";
  return next;
}

export default function ContactForm() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const [errors, setErrors] = useState<Errors>({});
  const [submitting, setSubmitting] = useState(false);

  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const next = validate(name, email, message);
    setErrors(next);
    if (Object.keys(next).length > 0) return;
    setSubmitting(true);
    window.setTimeout(() => {
      router.push("/thank-you");
    }, 450);
  };

  const field =
    "w-full rounded-xl border bg-white/5 px-4 py-3 text-[15px] text-foreground outline-none transition-colors placeholder:text-mist/70";
  const ok = "border-white/15 focus:border-leaf";
  const bad = "border-red-400/70 focus:border-red-400";

  return (
    <form onSubmit={onSubmit} noValidate className="mt-2 space-y-5">
      <div>
        <label htmlFor="contact-name" className="block text-[14px] font-medium text-foreground">
          Name
        </label>
        <input
          id="contact-name"
          name="name"
          autoComplete="name"
          value={name}
          onChange={(event) => setName(event.target.value)}
          aria-invalid={Boolean(errors.name)}
          aria-describedby={errors.name ? "contact-name-error" : undefined}
          className={`mt-2 ${field} ${errors.name ? bad : ok}`}
          placeholder="Your name"
        />
        {errors.name ? (
          <p id="contact-name-error" className="mt-2 text-[13px] text-red-300">
            {errors.name}
          </p>
        ) : null}
      </div>

      <div>
        <label htmlFor="contact-email" className="block text-[14px] font-medium text-foreground">
          Email
        </label>
        <input
          id="contact-email"
          name="email"
          type="email"
          autoComplete="email"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          aria-invalid={Boolean(errors.email)}
          aria-describedby={errors.email ? "contact-email-error" : undefined}
          className={`mt-2 ${field} ${errors.email ? bad : ok}`}
          placeholder="you@example.com"
        />
        {errors.email ? (
          <p id="contact-email-error" className="mt-2 text-[13px] text-red-300">
            {errors.email}
          </p>
        ) : null}
      </div>

      <div>
        <label htmlFor="contact-message" className="block text-[14px] font-medium text-foreground">
          Message
        </label>
        <textarea
          id="contact-message"
          name="message"
          rows={5}
          value={message}
          onChange={(event) => setMessage(event.target.value)}
          aria-invalid={Boolean(errors.message)}
          aria-describedby={errors.message ? "contact-message-error" : undefined}
          className={`mt-2 resize-y ${field} ${errors.message ? bad : ok}`}
          placeholder="What do you need?"
        />
        {errors.message ? (
          <p id="contact-message-error" className="mt-2 text-[13px] text-red-300">
            {errors.message}
          </p>
        ) : null}
      </div>

      <button
        type="submit"
        disabled={submitting}
        className="inline-flex h-11 w-full items-center justify-center rounded-full border border-white/35 px-5 text-[15px] text-foreground transition-colors hover:border-leaf hover:text-leaf disabled:cursor-wait disabled:opacity-50 sm:w-auto"
      >
        {submitting ? "Sending…" : "Send message"}
      </button>
    </form>
  );
}
