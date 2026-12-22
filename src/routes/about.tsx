import { createFileRoute } from "@tanstack/react-router";
import { ExternalLink, Github, Globe } from "lucide-react";

import { PageHeader, Panel } from "@/components/page-header";

export const Route = createFileRoute("/about")({
  head: () => ({
    meta: [
      { title: "About · Scaled CS Agent" },
      {
        name: "description",
        content:
          "The idea behind Scaled CS Agent: AI handles the volume, humans handle what matters.",
      },
      { property: "og:title", content: "About · Scaled CS Agent" },
      {
        property: "og:description",
        content:
          "The idea behind Scaled CS Agent: AI handles the volume, humans handle what matters.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: About,
});

const links = [
  {
    label: "Source code on GitHub",
    href: "https://github.com/mayasamantha-arch/healthy-handoff-hub",
    icon: Github,
  },
  {
    label: "Project site",
    href: "https://mayasamantha-arch.github.io/scaled-cs-agent/",
    icon: Globe,
  },
];

function About() {
  return (
    <>
      <PageHeader title="About" />
      <Panel className="max-w-3xl">
        <p className="font-display text-xl font-bold text-foreground sm:text-2xl">
          AI handles the volume, humans handle what matters.
        </p>
        <p className="mt-4 text-[15px] leading-relaxed text-muted-foreground">
          A customer success team can only hold so many conversations, yet every account deserves
          attention. Scaled CS Agent reads the signals for each account, scores its health with
          clear rules, and decides what to do next. For most accounts it drafts the right email
          itself. When the stakes are high (a large account at risk, a champion who has left, an
          angry customer with an open priority ticket, or a big expansion opportunity) it stops and
          hands over to a person, with a brief that explains the situation and a suggested first
          step. Every score and every decision is shown, so nothing the agent does is a black box.
          All data in this console is simulated.
        </p>
        <ul className="mt-6 grid gap-3 sm:grid-cols-2">
          {links.map((l) => (
            <li key={l.href}>
              <a
                href={l.href}
                target="_blank"
                rel="noreferrer"
                className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 rounded-lg border border-border px-4 py-3 transition-colors hover:border-primary/40 hover:bg-accent"
              >
                <l.icon className="size-5 text-primary" />
                <span className="min-w-0">
                  <span className="block text-sm font-semibold text-foreground">{l.label}</span>
                  <span className="block truncate text-xs text-muted-foreground">{l.href}</span>
                </span>
                <ExternalLink className="size-4 text-muted-foreground" />
              </a>
            </li>
          ))}
        </ul>
      </Panel>
    </>
  );
}
