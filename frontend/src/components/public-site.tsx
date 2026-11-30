"use client";

import { FormEvent, ReactNode, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { api } from "@/lib/api";
import "./public-site.css";

type AuthResult = { csrf_token?: string };
type PublicCapabilities = {
  demo_enabled: boolean;
  local_sign_in?: { email: string; password: string };
  registration_enabled: boolean;
  email_verification_enabled: boolean;
  password_reset_enabled: boolean;
};
function usePublicCapabilities() {
  const [capabilities, setCapabilities] = useState<PublicCapabilities | null>(
    null,
  );
  useEffect(() => {
    api<PublicCapabilities>("/public/config")
      .then(setCapabilities)
      .catch(() => {});
  }, []);
  return capabilities;
}
const industries = [
  {
    slug: "software",
    title: "Software & services",
    icon: "code-services",
    description: "Turn your expertise into your next client relationship.",
    detail:
      "Match your services to the right teams, keep research alongside every lead, and build proposals from your actual capabilities.",
    image: "catalog-laptop.png",
    fields: [
      "Technology stack",
      "Project budget",
      "Delivery window",
      "Portfolio evidence",
    ],
  },
  {
    slug: "trading",
    title: "Trading",
    icon: "trade-boxes",
    description: "Bring buyers, suppliers, and opportunities together.",
    detail:
      "Organize buyer requirements, supplier evidence, and commercial terms in one workspace, from first enquiry to a reviewed quotation.",
    image: "catalog-shipping-container.png",
    fields: [
      "Buyer region",
      "Order quantity",
      "Shipping terms",
      "Supplier evidence",
    ],
  },
  {
    slug: "products",
    title: "Product sales",
    icon: "shopping-cart",
    description: "Find the right market for what you make.",
    detail:
      "Connect your product catalog to relevant retailers and distributors, with clear minimum orders, price tiers, and a shared sales pipeline.",
    image: "catalog-desk-organizer.png",
    fields: [
      "Retailer type",
      "Product category",
      "Minimum order",
      "Price tier",
    ],
  },
];
const guides = [
  {
    slug: "your-first-workspace",
    category: "Getting started",
    title: "A clear start for your next opportunity",
    description:
      "Set up your workspace, define an ideal client, and make your first lead list.",
    icon: "overview-home",
    steps: [
      "Create an account and give your workspace a recognizable name.",
      "Describe your business, the industries you serve, and your ideal client's needs in workspace settings.",
      "Add a lead with its source and permission context. Keep unverified details visible for review.",
      "Add your products or services to the catalog, then build a proposal from the relevant offering.",
    ],
  },
  {
    slug: "responsible-lead-discovery",
    category: "Lead discovery",
    title: "Build a lead list with useful context",
    description:
      "Keep evidence, source permissions, and fit criteria close to every prospect.",
    icon: "search-discover",
    steps: [
      "Start with your own contacts or a permitted data source.",
      "Capture the company, contact details, source, and reason for fit.",
      "Review source information and consent before any outreach.",
      "Keep opted-out contacts on your suppression list and never restart contact without a valid basis.",
    ],
  },
  {
    slug: "your-ai-team",
    category: "Agents",
    title: "Give every agent a clear role",
    description:
      "Separate discovery, research, qualification, and review responsibilities.",
    icon: "ai-sparkles",
    steps: [
      "Open AI Agents to inspect each specialist's assigned responsibility.",
      "Set the agent's instructions and review its scope before enabling it.",
      "Connect a supported model provider when available. A configuration alone does not start a run.",
      "Review generated material and evidence before approving any external action.",
    ],
  },
  {
    slug: "review-before-outreach",
    category: "Outreach",
    title: "Keep a human in the review loop",
    description:
      "Understand why approving a draft and sending a message are different steps.",
    icon: "approval-check-circle",
    steps: [
      "Check the recipient, source permission, and suppression status.",
      "Read the entire draft and verify every claim against its source.",
      "Confirm sender details, postal address, and unsubscribe information.",
      "Approve the reviewed content. External sending requires a configured provider and a separate execution step.",
    ],
  },
  {
    slug: "build-better-proposals",
    category: "Proposals",
    title: "Make your next proposal easier to review",
    description:
      "Bring scope, catalog pricing, and client context into a single draft.",
    icon: "proposal-document",
    steps: [
      "Choose the relevant opportunity and confirm the buyer's requirements.",
      "Add catalog offerings with current prices, quantities, and currencies.",
      "Document scope, exclusions, delivery dates, and commercial assumptions.",
      "Save the draft for review. Share only after the final terms have been approved.",
    ],
  },
  {
    slug: "workspace-access",
    category: "Account",
    title: "Give your team the right access",
    description:
      "Understand workspace roles, session security, and the audit trail.",
    icon: "shield-security",
    steps: [
      "Create separate accounts for people who use the workspace.",
      "Choose the least permissive role that supports each person's work.",
      "Review membership and access when a person's responsibilities change.",
      "Use the audit log to review record changes and administrative actions.",
    ],
  },
];
function Icon({ name, className = "" }: { name: string; className?: string }) {
  return (
    <img
      className={`public-icon ${className}`}
      src={`/assets/icons/${name}.svg`}
      alt=""
      aria-hidden="true"
    />
  );
}
function Arrow() {
  return <span aria-hidden="true">↗</span>;
}
function Brand() {
  return (
    <Link href="/" className="public-brand" aria-label="ClientOS home">
      <img src="/assets/brand/clientos-symbol.png" alt="" />
      <span>ClientOS</span>
    </Link>
  );
}
function Field({
  label,
  children,
  hint,
}: {
  label: string;
  children: ReactNode;
  hint?: string;
}) {
  return (
    <label className="public-field">
      <span>{label}</span>
      {children}
      {hint && <small>{hint}</small>}
    </label>
  );
}
function ErrorNotice({ message }: { message: string }) {
  return message ? (
    <div className="public-notice public-error" role="alert">
      {message}
    </div>
  ) : null;
}
function errorMessage(error: unknown) {
  return error instanceof Error
    ? error.message
    : "We couldn't complete this request. Please try again.";
}

export default function PublicSite({ segments }: { segments: string[] }) {
  const route = segments[0] || "home";
  const [menu, setMenu] = useState(false);
  const [demoError, setDemoError] = useState("");
  const [demoBusy, setDemoBusy] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const capabilities = usePublicCapabilities();
  function openDemo() {
    if (capabilities?.demo_enabled === false) window.location.assign("/agent-a-thon");
    else dialog.current?.showModal();
  }

  async function enterDemo() {
    setDemoBusy(true);
    setDemoError("");
    try {
      await api<AuthResult>("/auth/demo", { method: "POST" });
      window.location.href = "/app";
    } catch (e) {
      setDemoError(errorMessage(e));
      setDemoBusy(false);
    }
  }
  if (["sign-in", "sign-up", "reset-password", "verify-email"].includes(route))
    return <AuthPage route={route} />;
  if (route === "onboarding") return <Onboarding />;
  let content: ReactNode;
  switch (route) {
    case "home":
      content = <Home openDemo={openDemo} />;
      break;
    case "product":
      content = <Product />;
      break;
    case "solutions":
      content = (
        <Solutions
          slug={segments[1]}
          openDemo={openDemo}
        />
      );
      break;
    case "pricing":
      content = <Pricing />;
      break;
    case "contact":
      content = <Contact />;
      break;
    case "resources":
      content = segments[1] ? <Article slug={segments[1]} /> : <Resources />;
      break;
    case "privacy":
    case "terms":
    case "security":
    case "legal":
      content = <Policy document={segments[1] || route} />;
      break;
    case "p":
      content = (
        <Unavailable
          title="This proposal is not available"
          text="The share link may have expired or been revoked. Ask the proposal owner for a new link."
        />
      );
      break;
    case "book":
      content = (
        <Unavailable
          title="Booking is not available yet"
          text="This workspace has not connected a public booking calendar. Contact the organizer to arrange a time."
        />
      );
      break;
    default:
      content = (
        <Unavailable
          title="Let's find your way back"
          text="We couldn't find that page. Explore ClientOS or return to your workspace."
        />
      );
  }
  return (
    <div className="public-site">
      <a className="public-skip" href="#public-main">
        Skip to content
      </a>
      <header className="public-header">
        <div className="public-container public-nav">
          <Brand />
          <nav
            aria-label="Main navigation"
            className={menu ? "public-links public-links-open" : "public-links"}
          >
            <Link
              href="/product"
              aria-current={route === "product" ? "page" : undefined}
            >
              Product
            </Link>
            <Link
              href="/solutions/software"
              aria-current={route === "solutions" ? "page" : undefined}
            >
              Solutions <span>⌄</span>
            </Link>
            <Link
              href="/pricing"
              aria-current={route === "pricing" ? "page" : undefined}
            >
              Pricing
            </Link>
            <Link
              href="/resources"
              aria-current={route === "resources" ? "page" : undefined}
            >
              Resources
            </Link>
          </nav>
          <div className="public-nav-actions">
            <Link href="/sign-in" className="public-signin">
              Sign in
            </Link>
            <Link href="/sign-up" className="public-button public-primary">
              Get started <Arrow />
            </Link>
            <button
              aria-label={menu ? "Close navigation" : "Open navigation"}
              aria-expanded={menu}
              className="public-menu"
              onClick={() => setMenu(!menu)}
            >
              {menu ? "×" : "☰"}
            </button>
          </div>
        </div>
      </header>
      <main id="public-main">{content}</main>
      <footer className="public-footer">
        <div className="public-container">
          <div className="public-footer-top">
            <div>
              <Brand />
              <p>
                Your next opportunity starts with
                <br />a better way to work.
              </p>
            </div>
            <div>
              <b>Platform</b>
              <Link href="/product">Product</Link>
              <Link href="/pricing">Pricing</Link>
              <Link href="/sign-in">Your workspace</Link>
            </div>
            <div>
              <b>Solutions</b>
              {industries.map((item) => (
                <Link key={item.slug} href={`/solutions/${item.slug}`}>
                  {item.title}
                </Link>
              ))}
            </div>
            <div>
              <b>Resources</b>
              <Link href="/resources">Guides & resources</Link>
              <Link href="/contact">Contact us</Link>
              <Link href="/legal/privacy">Privacy</Link>
              <Link href="/legal/terms">Terms</Link>
            </div>
          </div>
          <div className="public-footer-bottom">
            <span>
              © {new Date().getFullYear()} ClientOS. All rights reserved.
            </span>
            <span>
              <i /> Built for thoughtful growth.
            </span>
          </div>
        </div>
      </footer>
      <dialog
        className="public-demo-dialog"
        ref={dialog}
        aria-labelledby="public-demo-title"
      >
        <div className="public-dialog-head">
          <div>
            <span className="public-eyebrow">EXPLORE CLIENTOS</span>
            <h2 id="public-demo-title">Your next workspace, in focus.</h2>
          </div>
          <button
            className="public-close"
            aria-label="Close demo"
            onClick={() => dialog.current?.close()}
          >
            ×
          </button>
        </div>
        <img
          src="/assets/foregrounds/home-product-preview.png"
          alt="Illustrative ClientOS workspace with prospects, agent activity, and drafts for review"
        />
        <p>
          This sample workspace uses fictional companies and illustrative
          metrics. No external messages are sent.
        </p>
        <ErrorNotice message={demoError} />
        <button
          onClick={capabilities?.demo_enabled === false ? openDemo : enterDemo}
          disabled={demoBusy}
          className="public-button public-primary"
        >
          {capabilities?.demo_enabled === false
            ? "Explore live U.S. prospects"
            : demoBusy
              ? "Opening sample workspace…"
              : "Open interactive demo"}
          <Arrow />
        </button>
      </dialog>
    </div>
  );
}

function Home({ openDemo }: { openDemo: () => void }) {
  return (
    <>
      <section className="public-hero">
        <div className="public-container public-hero-inner">
          <div className="public-hero-copy">
            <span className="public-pill">
              <i /> Your client acquisition workspace
            </span>
            <h1>
              Find the right clients.
              <br />
              <em>
                Build the next
                <br className="public-wide-break" /> opportunity.
              </em>
            </h1>
            <p>
              From the first signal to the next client relationship. Bring your
              leads, AI team, outreach, and proposals together in one focused
              workspace.
            </p>
            <div className="public-cta-row">
              <Link className="public-button public-primary" href="/sign-up">
                Get started <span>→</span>
              </Link>
              <button
                className="public-button public-secondary"
                onClick={openDemo}
              >
                <Icon name="play" /> Explore demo
              </button>
            </div>
            <div className="public-hero-notes">
              <span>
                <Icon name="check" /> One connected workflow
              </span>
              <span>
                <Icon name="check" /> You're in control
              </span>
            </div>
          </div>
          <div className="public-hero-visual">
            <div className="public-orbit" />
            <div className="public-floating-label">
              <Icon name="ai-sparkles" />
              <span>
                Your AI team.
                <br />
                <b>Your next opportunity.</b>
              </span>
            </div>
            <button
              className="public-preview-button"
              onClick={openDemo}
              aria-label="Explore the sample ClientOS workspace"
            >
              <img
                src="/assets/foregrounds/home-product-preview.png"
                alt="Illustrative ClientOS workspace showing prospects, AI agent activity and drafts ready for review"
              />
            </button>
            <div className="public-preview-caption">
              <i /> PRODUCT PREVIEW · SAMPLE DATA
            </div>
          </div>
        </div>
      </section>
      <section className="public-section public-container">
        <div className="public-section-heading">
          <div>
            <span className="public-eyebrow">BUILT AROUND YOUR BUSINESS</span>
            <h2>
              Different businesses.
              <br />
              One connected way forward.
            </h2>
          </div>
          <p>
            Whether you sell expertise, source opportunities, or bring products
            to market, keep the full client journey in view.
          </p>
        </div>
        <div className="public-industry-grid">
          {industries.map((item, i) => (
            <Link
              href={`/solutions/${item.slug}`}
              key={item.slug}
              className="public-industry-card"
            >
              <div className="public-card-top">
                <span className="public-icon-box">
                  <Icon name={item.icon} />
                </span>
                <span className="public-card-number">0{i + 1}</span>
              </div>
              <h3>{item.title}</h3>
              <p>{item.description}</p>
              <span className="public-card-link">
                Explore solution <span>→</span>
              </span>
            </Link>
          ))}
        </div>
      </section>
      <section className="public-section public-workflow-section">
        <div className="public-container">
          <div className="public-centered">
            <span className="public-eyebrow">
              FROM FIRST SIGNAL TO NEXT STEP
            </span>
            <h2>
              Less scattered work.
              <br />
              More meaningful progress.
            </h2>
            <p>
              A shared view of what matters, with your team in control at every
              step.
            </p>
          </div>
          <div className="public-flow">
            {[
              ["search-discover", "Discover", "Find the right fit"],
              ["target-qualification", "Qualify", "Turn evidence into context"],
              ["edit-pencil", "Draft", "Make every message relevant"],
              [
                "approval-check-circle",
                "Review",
                "Move forward with confidence",
              ],
              ["pipeline-kanban", "Track", "Keep the relationship moving"],
            ].map(([icon, title, description], i) => (
              <div className="public-flow-step" key={title}>
                <span className="public-flow-index">0{i + 1}</span>
                <div className="public-flow-icon">
                  <Icon name={icon} />
                </div>
                <h3>{title}</h3>
                <p>{description}</p>
              </div>
            ))}
          </div>
        </div>
      </section>
      <section className="public-section public-container public-team-section">
        <div className="public-team-graphic">
          <span className="public-pill">
            <i /> A team with a shared purpose
          </span>
          <div className="public-agent-orbit">
            <div className="public-agent-core">
              <img src="/assets/brand/clientos-symbol.png" alt="ClientOS" />
              <span>Orchestrator</span>
            </div>
            {[
              ["search-discover", "Discovery"],
              ["layers", "Research"],
              ["send-outreach", "Outreach"],
              ["proposal-document", "Proposals"],
            ].map(([icon, name]) => (
              <div className="public-orbit-agent" key={name}>
                <Icon name={icon} />
                <span>{name}</span>
              </div>
            ))}
          </div>
          <span className="public-graphic-caption">
            Specialists working together. People making the decisions.
          </span>
        </div>
        <div>
          <span className="public-eyebrow">YOUR TEAM, EXTENDED</span>
          <h2>
            Give the busywork
            <br />a team of its own.
          </h2>
          <p>
            Organize specialist agents around your workflow. Keep source
            evidence, instructions, and review checkpoints close to every
            action.
          </p>
          <ul className="public-check-list">
            <li>
              <Icon name="check" /> A clear role for every specialist
            </li>
            <li>
              <Icon name="check" /> Human review before external actions
            </li>
            <li>
              <Icon name="check" /> One history of decisions and changes
            </li>
          </ul>
          <Link
            href="/product#agents"
            className="public-button public-secondary"
          >
            Meet your AI team <span>→</span>
          </Link>
        </div>
      </section>
      <section className="public-bottom-cta public-container">
        <span className="public-eyebrow">MAKE ROOM FOR YOUR NEXT CLIENT</span>
        <h2>
          Your next opportunity
          <br />
          deserves a better workspace.
        </h2>
        <p>
          Start with your business. Build your workflow. Move forward together.
        </p>
        <Link href="/sign-up" className="public-button public-primary">
          Get started with ClientOS <span>→</span>
        </Link>
      </section>
    </>
  );
}

function Product() {
  const chapters = [
    [
      "discover",
      "search-discover",
      "Find the signal in the noise.",
      "Build focused lead lists with the company context, fit criteria, and source evidence your team needs to make the next decision.",
    ],
    [
      "agents",
      "ai-sparkles",
      "A clear role for every specialist.",
      "Configure discovery, research, qualification, outreach, and proposal agents in one place. Review instructions and readiness before starting work.",
    ],
    [
      "outreach",
      "send-outreach",
      "Thoughtful outreach starts with review.",
      "Keep campaign drafts, sender requirements, and suppression checks together. Approval records a decision; sending needs an available, configured provider.",
    ],
    [
      "proposals",
      "proposal-document",
      "Put your best offer in context.",
      "Bring your products, services, commercial terms, and client requirements into a proposal your team can review.",
    ],
    [
      "insights",
      "analytics-bars",
      "See the whole relationship.",
      "Track leads, opportunities, and pipeline progress with workspace reporting and a shared record of changes.",
    ],
  ];
  return (
    <>
      <PageHero
        eyebrow="THE CLIENTOS PLATFORM"
        title={
          <>
            The whole journey.
            <br />
            <em>One shared workspace.</em>
          </>
        }
        description="Connect the context, people, and decisions behind your next client relationship."
      />
      <nav
        className="public-chapter-nav public-container"
        aria-label="Product chapters"
      >
        {chapters.map(([id]) => (
          <a href={`#${id}`} key={id}>
            {id[0].toUpperCase() + id.slice(1)}
          </a>
        ))}
      </nav>
      <div className="public-container">
        {chapters.map(([id, icon, title, description], i) => (
          <section id={id} className="public-product-chapter" key={id}>
            <div>
              <span className="public-eyebrow">
                0{i + 1} / {id.toUpperCase()}
              </span>
              <h2>{title}</h2>
              <p>{description}</p>
              <Link
                href={`/sign-up?workflow=${id}`}
                className="public-button public-secondary"
              >
                Start with this workflow <span>→</span>
              </Link>
            </div>
            <div className="public-module-preview">
              <div className="public-module-header">
                <Icon name={icon} />
                <b>{id[0].toUpperCase() + id.slice(1)} workspace</b>
                <span className="public-pill">Preview</span>
              </div>
              <div className="public-module-lines">
                {[
                  "Your business context",
                  "Evidence & review",
                  "The next meaningful step",
                ].map((text, k) => (
                  <div key={text}>
                    <span>0{k + 1}</span>
                    <p>
                      {text}
                      <small>
                        {
                          [
                            "Keep the details that make a difference.",
                            "Make decisions with the full picture.",
                            "Bring your team along as you move forward.",
                          ][k]
                        }
                      </small>
                    </p>
                    <Icon name="check" />
                  </div>
                ))}
              </div>
              <span className="public-preview-caption">
                ILLUSTRATIVE WORKFLOW
              </span>
            </div>
          </section>
        ))}
      </div>
      <section id="integrations" className="public-section public-container">
        <span className="public-eyebrow">INTEGRATIONS</span>
        <h2>A workspace that knows its boundaries.</h2>
        <p>
          Provider authorization, account permissions, and deployment
          configuration determine which external operations are available.
        </p>
        <div className="public-industry-grid">
          {[
            [
              "Workspace data",
              "Available",
              "Manage leads, catalog items, proposals, tasks, and review decisions.",
            ],
            [
              "Email, calendar & CRM",
              "Requires setup",
              "External services need a supported provider adapter and authorized credentials.",
            ],
            [
              "AI model providers",
              "Requires setup",
              "Model execution needs a configured provider and an approved execution workflow.",
            ],
          ].map(([title, state, description]) => (
            <div className="public-industry-card" key={title}>
              <span className="public-pill">{state}</span>
              <h3>{title}</h3>
              <p>{description}</p>
            </div>
          ))}
        </div>
      </section>
    </>
  );
}
function PageHero({
  eyebrow,
  title,
  description,
}: {
  eyebrow: string;
  title: ReactNode;
  description: string;
}) {
  return (
    <section className="public-page-hero public-container">
      <span className="public-eyebrow">{eyebrow}</span>
      <h1>{title}</h1>
      <p>{description}</p>
    </section>
  );
}
function Solutions({
  slug,
  openDemo,
}: {
  slug?: string;
  openDemo: () => void;
}) {
  const item = industries.find(
    (industry) => industry.slug === (slug || "software"),
  );
  if (!item)
    return (
      <Unavailable
        title="Find the right solution"
        text="Explore ClientOS for software and services, trading, or product sales."
      />
    );
  return (
    <>
      <PageHero
        eyebrow={`CLIENTOS FOR ${item.title.toUpperCase()}`}
        title={
          <>
            Your business is unique.
            <br />
            <em>Your workflow should fit.</em>
          </>
        }
        description={item.detail}
      />
      <nav className="public-industry-tabs public-container">
        {industries.map((industry) => (
          <Link
            key={industry.slug}
            href={`/solutions/${industry.slug}`}
            aria-current={industry.slug === item.slug ? "page" : undefined}
          >
            <Icon name={industry.icon} />
            {industry.title}
          </Link>
        ))}
      </nav>
      <section className="public-solution-feature public-container">
        <div>
          <span className="public-eyebrow">MADE FOR YOUR NEXT OPPORTUNITY</span>
          <h2>
            Keep the right
            <br />
            details in view.
          </h2>
          <p>
            Start with a setup shaped around {item.title.toLowerCase()}. Change
            your preferences at any time as your business grows.
          </p>
          <div className="public-solution-fields">
            {item.fields.map((field) => (
              <span key={field}>
                <Icon name="check" />
                {field}
              </span>
            ))}
          </div>
          <Link
            className="public-button public-primary"
            href={`/sign-up?vertical=${item.slug}`}
          >
            Use this setup <span>→</span>
          </Link>
        </div>
        <div className="public-solution-image">
          <img src={`/assets/catalog/${item.image}`} alt={item.title} />
        </div>
      </section>
      <section className="public-section public-container">
        <div className="public-sample-card">
          <div>
            <span className="public-pill">Fictional sample</span>
            <h3>From a promising lead to a reviewed proposal.</h3>
            <p>
              Explore how research, qualification, and offers come together in a
              shared workspace.
            </p>
          </div>
          <button className="public-button public-secondary" onClick={openDemo}>
            Open example <span>→</span>
          </button>
        </div>
      </section>
    </>
  );
}
function Pricing() {
  const [yearly, setYearly] = useState(false);
  const [volume, setVolume] = useState(500);
  return (
    <>
      <PageHero
        eyebrow="PLANS & USAGE"
        title={
          <>
            Room for your next stage.
            <br />
            <em>Clarity at every step.</em>
          </>
        }
        description="Choose a starting point for your team. Plan names and monthly prices below are illustrative design examples, not a commercial offer."
      />
      <section className="public-container public-pricing">
        <div className="public-billing-toggle" aria-label="Billing period">
          <button aria-pressed={!yearly} onClick={() => setYearly(false)}>
            Monthly
          </button>
          <button aria-pressed={yearly} onClick={() => setYearly(true)}>
            Yearly
          </button>
        </div>
        <div className="public-pricing-note">
          Illustrative pricing ·{" "}
          {yearly
            ? "Annual prices have not been published."
            : "Final prices and included usage require confirmation."}
        </div>
        <div className="public-plan-grid">
          {[
            [
              "Starter",
              "49",
              "A focused start for your client journey.",
              "Your own acquisition workspace",
              "Lead and opportunity management",
              "Catalog and proposal drafts",
              "Human review controls",
            ],
            [
              "Growth",
              "149",
              "Bring your team and workflow together.",
              "Everything in Starter",
              "Team collaboration",
              "Campaign planning and review",
              "Workspace reporting",
            ],
            [
              "Scale",
              "399",
              "A shared foundation for complex work.",
              "Everything in Growth",
              "Roles and permissions",
              "Advanced workflow configuration",
              "Deployment planning",
            ],
          ].map(([title, price, description, ...features], index) => (
            <article
              className={`public-plan ${index === 1 ? "public-plan-featured" : ""}`}
              key={title}
            >
              {index === 1 && (
                <span className="public-plan-ribbon">ROOM TO GROW</span>
              )}
              <h3>{title}</h3>
              <p>{description}</p>
              <div className="public-plan-price">
                {yearly ? (
                  <strong>Let's talk</strong>
                ) : (
                  <>
                    <strong>${price}</strong>
                    <span>/ month</span>
                  </>
                )}
              </div>
              <span className="public-plan-caption">
                {yearly
                  ? "Request an annual quote"
                  : "Illustrative monthly subscription"}
              </span>
              <Link
                className={`public-button ${index === 1 ? "public-primary" : "public-secondary"}`}
                href={`/sign-up?plan=${title.toLowerCase()}&period=${yearly ? "yearly" : "monthly"}`}
              >
                Choose {title} <span>→</span>
              </Link>
              <ul className="public-check-list">
                {features.map((feature) => (
                  <li key={feature}>
                    <Icon name="check" />
                    {feature}
                  </li>
                ))}
              </ul>
            </article>
          ))}
        </div>
        <div className="public-sample-card">
          <div>
            <h3>Estimate your workflow volume</h3>
            <p>
              Adjust your expected monthly lead volume. Usage charges are not
              calculated until approved unit rates are available.
            </p>
          </div>
          <Field label={`${volume.toLocaleString()} leads / month`}>
            <input
              type="range"
              min="100"
              max="10000"
              step="100"
              value={volume}
              onChange={(e) => setVolume(Number(e.target.value))}
            />
          </Field>
        </div>
        <div className="public-faq">
          <h2>A few things to know.</h2>
          {[
            [
              "Does selecting a plan start a subscription?",
              "No. Plan selection is a preference carried into account setup. No payment is taken and no subscription begins here.",
            ],
            [
              "What are AI usage credits?",
              "Model and provider operations may incur usage costs. Provider credentials, rates, and limits must be configured and confirmed before execution.",
            ],
            [
              "Can I use my own tools?",
              "External services require supported adapters and authorized provider accounts. Check integration readiness in your workspace before relying on an external operation.",
            ],
            [
              "Need a different setup?",
              "Tell us about your team and workflow on the contact page. We'll record your requirements for review.",
            ],
          ].map(([question, answer]) => (
            <details key={question}>
              <summary>
                {question}
                <span>+</span>
              </summary>
              <p>{answer}</p>
            </details>
          ))}
        </div>
        <div className="public-centered">
          <Link
            href="/contact?purpose=pricing"
            className="public-button public-secondary"
          >
            Talk about your requirements <Arrow />
          </Link>
        </div>
      </section>
    </>
  );
}

function Contact() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [receipt, setReceipt] = useState<{
    id?: string;
    reference?: string;
    email?: string;
  } | null>(null);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    setBusy(true);
    setError("");
    try {
      const payload = Object.fromEntries(data.entries());
      const result = await api<{
        id?: string;
        reference?: string;
        email?: string;
      }>("/public/contact", {
        method: "POST",
        body: JSON.stringify({
          ...payload,
          marketing_consent: data.get("marketing_consent") === "on",
        }),
      });
      setReceipt({ ...result, email: String(data.get("email")) });
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="public-container public-contact">
      <div>
        <span className="public-eyebrow">LET'S TALK ABOUT YOUR BUSINESS</span>
        <h1>
          Start with
          <br />a conversation.
        </h1>
        <p>
          Tell us what you're building and where you want to go. We'll help you
          shape the right starting point.
        </p>
        <div className="public-contact-points">
          {[
            [
              "users-leads",
              "Your business, in context",
              "Share your goals, your team, and the way you work.",
            ],
            [
              "workflow-nodes",
              "A workflow that fits",
              "Explore where a shared workspace could make a difference.",
            ],
            [
              "shield-security",
              "A clear next step",
              "No automatic subscription, booking, or outreach.",
            ],
          ].map(([icon, title, description]) => (
            <div key={title}>
              <span className="public-icon-box">
                <Icon name={icon} />
              </span>
              <div>
                <h3>{title}</h3>
                <p>{description}</p>
              </div>
            </div>
          ))}
        </div>
      </div>
      <div className="public-contact-form">
        {receipt ? (
          <div className="public-contact-success">
            <span className="public-success-icon">✓</span>
            <h2>Your request is saved.</h2>
            <p>
              Contact destination: <b>{receipt.email}</b>
            </p>
            <p>
              Reference: <code>{receipt.reference || receipt.id}</code>
            </p>
            <p>
              Live calendar booking is not connected. Your request is available
              for the workspace team to review.
            </p>
            <Link href="/" className="public-button public-primary">
              Back to ClientOS <span>→</span>
            </Link>
          </div>
        ) : (
          <form onSubmit={submit}>
            <h2>Tell us a little about yourself.</h2>
            <div className="public-form-grid">
              <Field label="Full name">
                <input
                  name="name"
                  autoComplete="name"
                  required
                  maxLength={120}
                  placeholder="Your name"
                />
              </Field>
              <Field label="Business name">
                <input
                  name="company"
                  autoComplete="organization"
                  required
                  maxLength={160}
                  placeholder="Your company"
                />
              </Field>
            </div>
            <Field label="Work email">
              <input
                name="email"
                type="email"
                autoComplete="email"
                required
                maxLength={254}
                placeholder="you@company.com"
              />
            </Field>
            <div className="public-form-grid">
              <Field label="Industry">
                <select name="industry" required defaultValue="">
                  <option value="" disabled>
                    Select your industry
                  </option>
                  {industries.map((item) => (
                    <option key={item.slug} value={item.slug}>
                      {item.title}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Team size">
                <select name="team_size" defaultValue="1-5">
                  <option>1-5</option>
                  <option>6-20</option>
                  <option>21-50</option>
                  <option>51+</option>
                </select>
              </Field>
            </div>
            <Field label="What would you like to explore?">
              <select name="goal" defaultValue="Product demo">
                <option>Product demo</option>
                <option>Pricing and deployment</option>
                <option>Integrations and workflows</option>
                <option>Something else</option>
              </select>
            </Field>
            <Field label="Anything else? (optional)">
              <textarea
                name="message"
                maxLength={4000}
                rows={4}
                placeholder="A little about your goals…"
              />
            </Field>
            <label className="public-checkbox">
              <input type="checkbox" name="marketing_consent" />
              <span>
                I'd also like to receive occasional product updates. (Optional)
              </span>
            </label>
            <ErrorNotice message={error} />
            <button
              disabled={busy}
              className="public-button public-primary public-full"
            >
              {busy ? "Sending request…" : "Request a conversation"}
              <span>→</span>
            </button>
            <p className="public-form-footnote">
              Submitting records your request and contact details. It does not
              subscribe you to a plan.
            </p>
          </form>
        )}
      </div>
    </section>
  );
}

function Resources() {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("All guides");
  useEffect(() => {
    setQuery(
      (new URLSearchParams(window.location.search).get("q") || "").slice(
        0,
        200,
      ),
    );
  }, []);
  const results = guides.filter(
    (guide) =>
      (category === "All guides" || guide.category === category) &&
      `${guide.title} ${guide.description}`
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
  );
  return (
    <>
      <PageHero
        eyebrow="GUIDES & RESOURCES"
        title={
          <>
            A little clarity.
            <br />
            <em>A better next step.</em>
          </>
        }
        description="Practical guidance for building a thoughtful client-acquisition workflow."
      />
      <section className="public-container public-resource-section">
        <label className="public-resource-search">
          <Icon name="search-discover" />
          <input
            aria-label="Search resources"
            maxLength={200}
            placeholder="Search guides and resources…"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              window.history.replaceState(
                null,
                "",
                `/resources${e.target.value ? `?q=${encodeURIComponent(e.target.value)}` : ""}`,
              );
            }}
          />
        </label>
        <div className="public-resource-filters">
          {["All guides", ...guides.map((guide) => guide.category)].map(
            (item) => (
              <button
                key={item}
                aria-pressed={category === item}
                onClick={() => setCategory(item)}
              >
                {item}
              </button>
            ),
          )}
        </div>
        <p className="public-result-count" aria-live="polite">
          {results.length} guides
        </p>
        <div className="public-industry-grid">
          {results.map((guide) => (
            <Link
              className="public-industry-card public-resource-card"
              href={`/resources/${guide.slug}`}
              key={guide.slug}
            >
              <div className="public-card-top">
                <span className="public-icon-box">
                  <Icon name={guide.icon} />
                </span>
                <span className="public-eyebrow">{guide.category}</span>
              </div>
              <h3>{guide.title}</h3>
              <p>{guide.description}</p>
              <span className="public-card-link">
                Read guide <span>→</span>
              </span>
            </Link>
          ))}
        </div>
        {results.length === 0 && (
          <div className="public-empty">
            <h3>No guides match that search.</h3>
            <button
              className="public-button public-secondary"
              onClick={() => {
                setQuery("");
                setCategory("All guides");
                window.history.replaceState(null, "", "/resources");
              }}
            >
              Browse all guides
            </button>
          </div>
        )}
      </section>
    </>
  );
}
function Article({ slug }: { slug: string }) {
  const guide = guides.find((item) => item.slug === slug);
  const [copied, setCopied] = useState("");
  const [feedback, setFeedback] = useState("");
  const [feedbackError, setFeedbackError] = useState("");
  useEffect(() => {
    try {
      setFeedback(
        localStorage.getItem(`clientos-guide-feedback-${slug}`) || "",
      );
    } catch {}
  }, [slug]);
  function rate(choice: string) {
    setFeedbackError("");
    try {
      localStorage.setItem(`clientos-guide-feedback-${slug}`, choice);
      setFeedback(choice);
    } catch {
      setFeedbackError(
        "Could not save feedback in this browser. Try again after enabling browser storage.",
      );
    }
  }
  if (!guide)
    return (
      <Unavailable
        title="This guide isn't available"
        text="Find the next step in our collection of published product guides."
      />
    );
  async function copy() {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied("Link copied");
    } catch {
      setCopied(window.location.href);
    }
  }
  return (
    <article className="public-article public-container">
      <Link href="/resources" className="public-back">
        ← All resources
      </Link>
      <span className="public-eyebrow">
        {guide.category.toUpperCase()} · 4 MIN READ
      </span>
      <h1>{guide.title}</h1>
      <p className="public-article-summary">{guide.description}</p>
      <div className="public-article-meta">
        <span>ClientOS product guide · November 12, 2026</span>
        <button className="public-button public-secondary" onClick={copy}>
          {copied || "Copy link"}
        </button>
      </div>
      <nav className="public-article-toc" aria-label="In this guide">
        <b>In this guide</b>
        {guide.steps.map((_, i) => (
          <a key={i} href={`#step-${i + 1}`}>
            Step {i + 1}
          </a>
        ))}
      </nav>
      {guide.steps.map((step, i) => (
        <section key={step} id={`step-${i + 1}`} tabIndex={-1}>
          <span className="public-eyebrow">STEP 0{i + 1}</span>
          <h2>{step.split(".")[0]}.</h2>
          <p>
            {i === 0
              ? "Start with information your team can verify. Keep the workspace aligned with how your business actually operates."
              : i === 1
                ? "Use clear names and enough context for another teammate to understand the decision. You can revisit and edit workspace records as details change."
                : i === 2
                  ? "Treat missing information as a review item. A saved record or selected option does not establish that an external service is connected."
                  : "Review the outcome in your workspace. Keep external actions separate from drafts and approvals, and check provider readiness before execution."}
          </p>
        </section>
      ))}
      <div className="public-article-feedback">
        <b>Was this guide helpful?</b>
        <div>
          <button
            className="public-button public-secondary"
            aria-pressed={feedback === "helpful"}
            onClick={() => rate("helpful")}
          >
            Yes, helpful
          </button>
          <button
            className="public-button public-secondary"
            aria-pressed={feedback === "not-helpful"}
            onClick={() => rate("not-helpful")}
          >
            Not quite
          </button>
        </div>
        {feedback && (
          <p role="status">Your feedback is saved on this browser.</p>
        )}
        <ErrorNotice message={feedbackError} />
      </div>
      <div className="public-sample-card">
        <div>
          <h3>Ready to put it into practice?</h3>
          <p>Bring your next client journey into focus.</p>
        </div>
        <Link href="/sign-up" className="public-button public-primary">
          Create your workspace <span>→</span>
        </Link>
      </div>
    </article>
  );
}
function Policy({ document }: { document: string }) {
  const name =
    document === "legal"
      ? "Policy"
      : document[0].toUpperCase() + document.slice(1);
  return (
    <section className="public-article public-container">
      <span className="public-eyebrow">CLIENTOS POLICIES</span>
      <h1>{name}</h1>
      <div className="public-notice">
        An approved {name.toLowerCase()} document has not been published for
        this deployment.
      </div>
      <p>
        Contact the workspace operator for the applicable terms, privacy
        information, and data handling policies before using this deployment
        with personal or confidential information.
      </p>
      <h2>Current application behavior</h2>
      <p>
        The application uses essential session and security cookies for
        authentication. This build does not load optional analytics or
        advertising trackers.
      </p>
      <Link href="/contact" className="public-button public-secondary">
        Contact the operator <span>→</span>
      </Link>
    </section>
  );
}
function Unavailable({ title, text }: { title: string; text: string }) {
  return (
    <section className="public-empty public-container">
      <span className="public-icon-box">
        <Icon name="info-circle" />
      </span>
      <h1>{title}</h1>
      <p>{text}</p>
      <div className="public-cta-row">
        <Link href="/" className="public-button public-primary">
          Back to home <span>→</span>
        </Link>
        <Link href="/resources" className="public-button public-secondary">
          Browse guides
        </Link>
      </div>
    </section>
  );
}

function AuthPage({ route }: { route: string }) {
  const signup = route === "sign-up";
  const reset = route === "reset-password";
  const verify = route === "verify-email";
  const capabilities = usePublicCapabilities();
  const formRef = useRef<HTMLFormElement>(null);
  const formEdited = useRef(false);
  const [prefilled, setPrefilled] = useState(false);
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [plan, setPlan] = useState("");
  useEffect(() => {
    const value = new URLSearchParams(window.location.search).get("plan");
    if (value && ["starter", "growth", "scale"].includes(value)) setPlan(value);
  }, []);
  useEffect(() => {
    if (
      route !== "sign-in" ||
      !capabilities?.demo_enabled ||
      !capabilities.local_sign_in ||
      formEdited.current ||
      !["localhost", "127.0.0.1", "[::1]"].includes(window.location.hostname)
    )
      return;
    const email = formRef.current?.elements.namedItem(
      "email",
    ) as HTMLInputElement | null;
    const password = formRef.current?.elements.namedItem(
      "password",
    ) as HTMLInputElement | null;
    if (!email || !password || email.value || password.value) return;
    email.value = capabilities.local_sign_in.email;
    password.value = capabilities.local_sign_in.password;
    setPrefilled(true);
  }, [route, capabilities]);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy(true);
    setError("");
    setNotice("");
    try {
      if (reset) {
        await api("/auth/forgot-password", {
          method: "POST",
          body: JSON.stringify({ email: form.get("email") }),
        });
        setNotice(
          "If an eligible account exists, recovery instructions have been requested.",
        );
      } else {
        const result = await api<AuthResult>(
          signup ? "/auth/register" : "/auth/login",
          {
            method: "POST",
            body: JSON.stringify(
              signup
                ? {
                    name: form.get("name"),
                    email: form.get("email"),
                    password: form.get("password"),
                    workspace_name: form.get("workspace_name"),
                  }
                : { email: form.get("email"), password: form.get("password") },
            ),
          },
        );
        if (result.csrf_token)
          sessionStorage.setItem("clientos_csrf", result.csrf_token);
        const preferences = new URLSearchParams(window.location.search);
        const target = preferences.get("next");
        const safeTarget =
          target && (target === "/app" || target.startsWith("/app/"))
            ? target
            : "/app";
        window.location.href = signup
          ? `/onboarding${preferences.toString() ? `?${preferences}` : ""}`
          : safeTarget;
      }
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }
  async function demo() {
    setBusy(true);
    setError("");
    try {
      await api<AuthResult>("/auth/demo", { method: "POST" });
      window.location.href = "/app";
    } catch (e) {
      setError(errorMessage(e));
      setBusy(false);
    }
  }
  return (
    <div className={`public-site auth-page ${signup ? "auth-signup" : ""}`}>
      <aside className="auth-art">
        <Brand />
        <div className="auth-art-copy">
          <span className="public-eyebrow">YOUR NEXT CHAPTER STARTS HERE</span>
          <h1>
            {signup ? (
              <>
                Good relationships.
                <br />
                Great possibilities.
              </>
            ) : (
              <>
                Your next client.
                <br />
                Your next opportunity.
              </>
            )}
          </h1>
          <p>
            One workspace for the people, possibilities, and progress ahead.
          </p>
        </div>
        {!signup && (
          <img
            className="auth-orbit-image"
            src="/assets/foregrounds/auth-orbit-overlay.png"
            alt=""
          />
        )}
        <div className="auth-art-cards">
          <div>
            <Icon name="search-discover" />
            <b>Find your fit</b>
            <span>Meaningful context for every lead.</span>
          </div>
          <div>
            <Icon name="ai-sparkles" />
            <b>Work as one</b>
            <span>Your team and workflow, together.</span>
          </div>
        </div>
        <span className="auth-art-foot">
          From discovery to a client relationship.
        </span>
      </aside>
      <main className="auth-main">
        <div className="auth-top">
          <Link href="/">← Back to home</Link>
          <span>
            {signup ? "Already have an account?" : "New to ClientOS?"}{" "}
            <Link href={signup ? "/sign-in" : "/sign-up"}>
              {signup ? "Sign in" : "Create account"}
            </Link>
          </span>
        </div>
        <div className="auth-form-wrap">
          <span className="auth-mobile-brand">
            <Brand />
          </span>
          <span className="public-eyebrow">
            {signup
              ? "A NEW WAY FORWARD"
              : reset
                ? "ACCOUNT RECOVERY"
                : verify
                  ? "ACCOUNT STATUS"
                  : "WELCOME BACK"}
          </span>
          <h1>
            {signup
              ? "Create your workspace."
              : reset
                ? "Forgot your password?"
                : verify
                  ? "Check your account status."
                  : "Good to see you again."}
          </h1>
          <p>
            {signup
              ? "Bring your next opportunity into focus."
              : reset
                ? "Contact your workspace administrator for account recovery."
                : verify
                  ? "Email verification requires a configured mail provider."
                  : "Sign in to your ClientOS workspace."}
          </p>
          {verify ? (
            <>
              <div className="public-notice">
                No active verification challenge is available on this page.
                Contact your workspace operator if you need help verifying your
                email.
              </div>
              <Link
                className="public-button public-primary public-full"
                href="/sign-in"
              >
                Return to sign in <span>→</span>
              </Link>
            </>
          ) : (
            <form
              ref={formRef}
              onInput={() => {
                formEdited.current = true;
              }}
              onSubmit={submit}
            >
              {signup && capabilities?.registration_enabled === false && (
                <div className="public-notice">
                  Account registration is closed on this deployment. Contact
                  your workspace administrator for access.
                </div>
              )}
              {reset && (
                <div className="public-notice">
                  Password recovery email is not configured for this deployment.
                  Your workspace administrator must enable a mail provider
                  before reset links can be sent.
                </div>
              )}
              {signup && (
                <>
                  <div className="public-form-grid">
                    <Field label="Full name">
                      <input
                        required
                        name="name"
                        autoComplete="name"
                        maxLength={120}
                        placeholder="Your full name"
                      />
                    </Field>
                    <Field label="Workspace name">
                      <input
                        required
                        name="workspace_name"
                        autoComplete="organization"
                        maxLength={120}
                        placeholder="Your company"
                      />
                    </Field>
                  </div>
                  {plan && (
                    <div className="auth-plan">
                      <span>
                        Plan preference: <b>{plan}</b>
                      </span>
                      <button type="button" onClick={() => setPlan("")}>
                        Clear
                      </button>
                      <small>No subscription or payment starts here.</small>
                    </div>
                  )}
                </>
              )}
              {prefilled && (
                <div className="public-notice">
                  Local demo credentials are filled in. Select Sign in to open
                  your sample workspace.
                </div>
              )}
              <Field label="Work email">
                <input
                  required
                  type="email"
                  name="email"
                  autoComplete="email"
                  maxLength={254}
                  placeholder="you@company.com"
                  disabled={reset}
                />
              </Field>
              {!reset && (
                <Field
                  label="Password"
                  hint={
                    signup
                      ? "Use at least 12 characters. A longer, unique passphrase is best."
                      : undefined
                  }
                >
                  <span className="auth-password">
                    <input
                      name="password"
                      type={show ? "text" : "password"}
                      minLength={signup ? 12 : 1}
                      maxLength={128}
                      required
                      autoComplete={
                        signup ? "new-password" : "current-password"
                      }
                      placeholder={
                        signup
                          ? "Create a strong password"
                          : "Enter your password"
                      }
                    />
                    <button
                      type="button"
                      onClick={() => setShow(!show)}
                      aria-label={show ? "Hide password" : "Show password"}
                    >
                      <Icon name="eye" />
                    </button>
                  </span>
                </Field>
              )}
              {!signup && !reset && (
                <div className="auth-form-options">
                  <span>
                    <Icon name="lock" /> Secure workspace session
                  </span>
                  <Link href="/reset-password">Forgot password?</Link>
                </div>
              )}
              {signup && (
                <p className="public-form-footnote">
                  Create an account for this deployment. Review the operator's{" "}
                  <Link href="/legal/terms">terms</Link> and{" "}
                  <Link href="/legal/privacy">privacy information</Link> before
                  adding business data.
                </p>
              )}
              <ErrorNotice message={error} />
              {notice && (
                <div className="public-notice" role="status">
                  {notice}
                </div>
              )}
              <button
                disabled={
                  busy ||
                  reset ||
                  (signup && capabilities?.registration_enabled === false)
                }
                className="public-button public-primary public-full"
              >
                {busy
                  ? "Please wait…"
                  : signup
                    ? "Create account"
                    : reset
                      ? "Request reset link"
                      : "Sign in"}
                <span>→</span>
              </button>
              {reset && (
                <Link className="auth-back-signin" href="/sign-in">
                  ← Back to sign in
                </Link>
              )}
            </form>
          )}
          {!reset && !verify && (
            <>
              <div className="auth-divider">
                <span>or take a look around</span>
              </div>
              {capabilities?.demo_enabled === false ? (
                <Link href="/agent-a-thon" className="public-button public-secondary public-full">
                  Explore live U.S. prospects
                </Link>
              ) : (
                <>
                  <button disabled={busy} className="public-button public-secondary public-full" onClick={demo}>
                    <Icon name="play" /> Explore the sample workspace
                  </button>
                  <p className="public-form-footnote">Fictional sample data.</p>
                </>
              )}
            </>
          )}
        </div>
        <div className="auth-bottom">
          <span>© {new Date().getFullYear()} ClientOS</span>
          <div>
            <Link href="/legal/privacy">Privacy</Link>
            <Link href="/contact">Need help?</Link>
          </div>
        </div>
      </main>
    </div>
  );
}

function Onboarding() {
  const steps = ["Business", "Ideal clients", "Offer", "Connections", "Review"];
  const [step, setStep] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [values, setValues] = useState<Record<string, string>>({
    workspace_name: "",
    website: "",
    vertical: "software",
    timezone: "Asia/Karachi",
    currency: "USD",
    target_regions: "",
    target_industry: "",
    company_size: "11-50",
    contact_roles: "",
    exclusions: "",
    offering: "",
    differentiators: "",
    tone: "Professional and approachable",
  });
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const vertical = params.get("vertical");
    if (vertical && industries.some((item) => item.slug === vertical))
      setValues((old) => ({ ...old, vertical }));
    api<Record<string, unknown>>("/settings")
      .then((settings) => {
        const saved = settings.onboarding as
          | { values?: Record<string, string>; step?: number }
          | undefined;
        if (saved?.values) {
          setValues((old) => ({
            ...old,
            ...saved.values,
            workspace_name:
              saved.values?.workspace_name ||
              String(settings.workspace_name || old.workspace_name),
            vertical:
              vertical && industries.some((item) => item.slug === vertical)
                ? vertical
                : saved.values?.vertical || old.vertical,
          }));
          setStep(Math.min(saved.step || 0, 4));
        }
      })
      .catch(() => {});
  }, []);
  function input(
    key: string,
    placeholder = "",
    type = "text",
    required = false,
  ) {
    return (
      <input
        type={type}
        value={values[key] || ""}
        maxLength={500}
        required={required}
        placeholder={placeholder}
        onChange={(e) =>
          setValues((old) => ({ ...old, [key]: e.target.value }))
        }
      />
    );
  }
  async function next(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      await api("/settings", {
        method: "PATCH",
        body: JSON.stringify({
          onboarding: {
            version: 1,
            step: Math.min(step + 1, 4),
            completed: step === 4,
            values,
          },
          workspace_name: values.workspace_name,
          vertical: values.vertical,
          timezone: values.timezone,
          currency: values.currency,
        }),
      });
      if (step === 4) window.location.href = "/app";
      else setStep(step + 1);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="public-site auth-onboarding">
      <header>
        <Brand />
        <Link href="/app">Go to workspace →</Link>
      </header>
      <div className="auth-onboarding-layout">
        <aside>
          <span className="public-eyebrow">MAKE CLIENTOS YOURS</span>
          <h1>
            A good start.
            <br />A clear direction.
          </h1>
          <p>
            A little context helps your team focus on the opportunities that
            fit.
          </p>
          <ol>
            {steps.map((name, index) => (
              <li
                key={name}
                className={
                  index === step
                    ? "auth-step-current"
                    : index < step
                      ? "auth-step-complete"
                      : ""
                }
              >
                <span>{index < step ? "✓" : index + 1}</span>
                <div>
                  {name}
                  <small>
                    {
                      [
                        "The essentials about your business",
                        "Who you'd like to work with",
                        "What makes your offering different",
                        "The tools behind your workflow",
                        "One last look before you begin",
                      ][index]
                    }
                  </small>
                </div>
              </li>
            ))}
          </ol>
        </aside>
        <main>
          <form onSubmit={next}>
            <span className="public-eyebrow">STEP {step + 1} OF 5</span>
            <h2>
              {
                [
                  "Tell us about your business.",
                  "Who is your ideal client?",
                  "What do you bring to the table?",
                  "Connect when you're ready.",
                  "Your workspace, at a glance.",
                ][step]
              }
            </h2>
            <p>
              {
                [
                  "Start with the details your team will share.",
                  "Give your next lead list a clear direction.",
                  "Keep your offer grounded in your actual capabilities.",
                  "External services are optional. You can finish setup and configure them later.",
                  "Review your preferences. Finishing setup does not start outreach.",
                ][step]
              }
            </p>
            {step === 0 && (
              <>
                <Field label="Workspace name">
                  {input("workspace_name", "Your company", "text", true)}
                </Field>
                <Field label="Business website (optional)">
                  {input("website", "https://yourcompany.com", "url")}
                </Field>
                <Field label="Your business">
                  <select
                    value={values.vertical}
                    onChange={(e) =>
                      setValues((old) => ({ ...old, vertical: e.target.value }))
                    }
                  >
                    {industries.map((item) => (
                      <option key={item.slug} value={item.slug}>
                        {item.title}
                      </option>
                    ))}
                  </select>
                </Field>
                <div className="public-form-grid">
                  <Field label="Timezone">
                    <select
                      value={values.timezone}
                      onChange={(e) =>
                        setValues((old) => ({
                          ...old,
                          timezone: e.target.value,
                        }))
                      }
                    >
                      {[
                        "Asia/Karachi",
                        "UTC",
                        "Europe/London",
                        "America/New_York",
                        "America/Los_Angeles",
                        "Asia/Dubai",
                        "Asia/Singapore",
                      ].map((zone) => (
                        <option key={zone}>{zone}</option>
                      ))}
                    </select>
                  </Field>
                  <Field label="Display currency">
                    <select
                      value={values.currency}
                      onChange={(e) =>
                        setValues((old) => ({
                          ...old,
                          currency: e.target.value,
                        }))
                      }
                    >
                      {["USD", "EUR", "GBP", "PKR", "AED"].map((currency) => (
                        <option key={currency}>{currency}</option>
                      ))}
                    </select>
                  </Field>
                </div>
              </>
            )}
            {step === 1 && (
              <>
                <Field label="Target regions">
                  {input(
                    "target_regions",
                    "e.g. United States, United Kingdom",
                  )}
                </Field>
                <Field label="Industries">
                  {input("target_industry", "e.g. SaaS, healthcare, retail")}
                </Field>
                <Field label="Company size">
                  <select
                    value={values.company_size}
                    onChange={(e) =>
                      setValues((old) => ({
                        ...old,
                        company_size: e.target.value,
                      }))
                    }
                  >
                    {["1-10", "11-50", "51-200", "201-1000", "1000+"].map(
                      (size) => (
                        <option key={size}>{size}</option>
                      ),
                    )}
                  </select>
                </Field>
                <Field label="Contact roles">
                  {input("contact_roles", "e.g. Founder, Head of Operations")}
                </Field>
                <Field label="Exclusions (optional)">
                  {input("exclusions", "Who should not be included?")}
                </Field>
              </>
            )}
            {step === 2 && (
              <>
                <Field label="Products or services">
                  <textarea
                    rows={4}
                    maxLength={2000}
                    value={values.offering}
                    placeholder="Describe what your business offers…"
                    onChange={(e) =>
                      setValues((old) => ({ ...old, offering: e.target.value }))
                    }
                  />
                </Field>
                <Field label="What makes your offer different?">
                  <textarea
                    rows={3}
                    maxLength={2000}
                    value={values.differentiators}
                    onChange={(e) =>
                      setValues((old) => ({
                        ...old,
                        differentiators: e.target.value,
                      }))
                    }
                  />
                </Field>
                <Field label="Writing style">
                  {input("tone", "Professional and approachable")}
                </Field>
              </>
            )}
            {step === 3 && (
              <div className="auth-connection-list">
                {[
                  [
                    "email-envelope",
                    "Email",
                    "An authorized sender and provider adapter",
                  ],
                  [
                    "calendar",
                    "Calendar",
                    "A calendar provider and booking permissions",
                  ],
                  [
                    "database-crm",
                    "CRM",
                    "An authorized CRM account and supported adapter",
                  ],
                  [
                    "ai-sparkles",
                    "AI provider",
                    "A provider key and execution configuration",
                  ],
                ].map(([icon, title, detail]) => (
                  <div key={title}>
                    <Icon name={icon} />
                    <span>
                      <b>{title}</b>
                      <small>{detail}</small>
                    </span>
                    <span className="public-pill">Setup required</span>
                  </div>
                ))}
              </div>
            )}
            {step === 4 && (
              <div className="auth-review">
                {[
                  ["Workspace", values.workspace_name],
                  [
                    "Industry",
                    industries.find((item) => item.slug === values.vertical)
                      ?.title || values.vertical,
                  ],
                  ["Timezone", values.timezone],
                  ["Currency", values.currency],
                  ["Target regions", values.target_regions || "Not specified"],
                  ["Offer", values.offering || "Add to your catalog later"],
                  [
                    "Connections",
                    "Not connected — configure in your workspace",
                  ],
                ].map(([key, value]) => (
                  <div key={key}>
                    <span>{key}</span>
                    <b>{value}</b>
                  </div>
                ))}
              </div>
            )}
            <ErrorNotice message={error} />
            <div className="auth-onboarding-actions">
              {step > 0 && (
                <button
                  type="button"
                  className="public-button public-secondary"
                  onClick={() => setStep(step - 1)}
                >
                  ← Back
                </button>
              )}
              <button className="public-button public-primary" disabled={busy}>
                {busy
                  ? "Saving…"
                  : step === 4
                    ? "Finish setup"
                    : step === 3
                      ? "Continue without connections"
                      : "Save & continue"}{" "}
                <span>→</span>
              </button>
            </div>
          </form>
        </main>
      </div>
    </div>
  );
}
