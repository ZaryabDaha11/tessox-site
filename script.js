// Refuse to render inside someone else's frame (clickjacking defence; GitHub Pages can't send X-Frame-Options)
if (window.top !== window.self) {
  document.documentElement.style.display = "none";
  window.top.location = window.self.location;
}

// Mobile nav
const navToggle = document.getElementById("navToggle");
const navLinks = document.getElementById("navLinks");
function setMenu(open) {
  navLinks.classList.toggle("open", open);
  navToggle.setAttribute("aria-expanded", open);
  navToggle.setAttribute("aria-label", open ? "Close menu" : "Open menu");
}
navToggle.addEventListener("click", () => setMenu(!navLinks.classList.contains("open")));
navLinks.addEventListener("click", (e) => {
  if (e.target.tagName === "A") setMenu(false);
});
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && navLinks.classList.contains("open")) {
    setMenu(false);
    navToggle.focus();
  }
});

document.getElementById("year").textContent = new Date().getFullYear();

// Luhn checksum, so order numbers and phone numbers aren't mistaken for cards.
function luhn(s) {
  const digits = s.replace(/\D/g, "");
  let sum = 0;
  for (let i = 0; i < digits.length; i++) {
    let d = +digits[digits.length - 1 - i];
    if (i % 2) { d *= 2; if (d > 9) d -= 9; }
    sum += d;
  }
  return sum % 10 === 0;
}

// Leak-guard demo. Rules are checked in order; earlier rules win on overlap,
// so specific detectors come before the generic ones. `check` filters false positives.
const RULES = [
  { label: "Private key", re: /-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z ]*PRIVATE KEY-----/g },
  { label: "Anthropic API key", re: /\bsk-ant-[A-Za-z0-9_-]{20,}/g },
  { label: "OpenAI API key", re: /\bsk-(?:proj-)?[A-Za-z0-9_-]{20,}/g },
  { label: "AWS access key", re: /\b(?:AKIA|ASIA)[0-9A-Z]{16}\b/g },
  { label: "GitHub token", re: /\bgh[pousr]_[A-Za-z0-9]{30,}\b/g },
  { label: "Slack token", re: /\bxox[abprs]-[A-Za-z0-9-]{10,}/g },
  { label: "Google API key", re: /\bAIza[0-9A-Za-z_-]{35}\b/g },
  { label: "JWT", re: /\beyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/g },
  { label: "Connection string", re: /\b(?:postgres(?:ql)?|mysql|mongodb(?:\+srv)?|redis|amqp):\/\/[^\s'"]+/g },
  { label: "Credentials in URL", re: /\b[a-z][a-z0-9+.-]*:\/\/[^\s:@/]+:[^\s@/]+@[^\s'"]+/gi },
  { label: "Password", re: /\b\w*(?:password|passwd|pwd)\w*(?:\s*[:=]\s*|\s+is\s+)\S+/gi },
  { label: "Secret / API key", re: /\b\w*(?:api[_-]?key|access[_-]?key|secret|token)\w*\s*[:=]\s*["']?[^\s"']{8,}/gi },
  { label: "Card number", re: /\b\d(?:[ -]?\d){12,18}\b/g, check: luhn },
  { label: "Email address", re: /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g },
];

const EXAMPLE = `Hey, can you fix this script? It keeps failing.

OPENAI_API_KEY=sk-proj-Xk29fLq8Zt0iWm4Rv1Nc7yBa0YdEey5Hg3Jk
AWS_KEY=AKIAZ427QX4M92N8P45R
DATABASE_URL=postgres://admin:hunter2@db.internal:5432/prod
password: Summer2026!

Send any questions to sarah.jones@acme-corp.com`;

const input = document.getElementById("demoInput");
const output = document.getElementById("demoOutput");
const status = document.getElementById("demoStatus");

const escapeHtml = (s) =>
  s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

function scan(text) {
  const hits = [];
  for (const rule of RULES) {
    for (const m of text.matchAll(rule.re)) {
      if (rule.check && !rule.check(m[0])) continue;
      const start = m.index, end = start + m[0].length;
      if (!hits.some((h) => start < h.end && end > h.start)) hits.push({ start, end, label: rule.label });
    }
  }
  return hits.sort((a, b) => a.start - b.start);
}

// Each secret becomes a black bar naming what was removed.
function render() {
  const text = input.value;
  const hits = scan(text);
  let html = "", pos = 0;
  hits.forEach((h, i) => {
    html += escapeHtml(text.slice(pos, h.start));
    html += `<span class="redacted" data-i="${i}">${escapeHtml(h.label)} removed</span>`;
    pos = h.end;
  });
  html += escapeHtml(text.slice(pos));
  output.innerHTML = html || '<span class="muted">Nothing to send.</span>';
  // Stagger for the page-load stamp (set through the CSSOM, which the CSP allows)
  output.querySelectorAll(".redacted").forEach((el) => el.style.setProperty("--i", el.dataset.i));

  if (hits.length) {
    status.textContent = `${hits.length} secret${hits.length > 1 ? "s" : ""} stopped`;
    status.className = "status warn";
  } else {
    status.textContent = "Safe to send";
    status.className = "status ok";
  }

}

// The page's one orchestrated moment: on load, the bars stamp over the example's secrets in turn.
input.value = EXAMPLE;
output.classList.add("is-intro");
render();
input.addEventListener("input", () => {
  output.classList.remove("is-intro");
  render();
});
document.getElementById("demoReset").addEventListener("click", () => {
  input.value = EXAMPLE;
  output.classList.remove("is-intro");
  void output.offsetWidth; // restart the stamp animation
  output.classList.add("is-intro");
  render();
});

// Contact form → n8n webhook. Falls back to mailto if no webhook is set or it can't be reached.
const CONTACT_WEBHOOK = "https://n8n-smartmarketer.duckdns.org/webhook/tessox-enquiry";
const CONTACT_EMAIL = "hello@tessox.com";

const contactForm = document.getElementById("contactForm");

// Arriving from a service page (e.g. /?topic=repair#contact) preselects that topic.
const TOPIC_FROM_PAGE = { repair: "Fix a broken automation", dlp: "AI data-leak prevention" };
const wantedTopic = TOPIC_FROM_PAGE[new URLSearchParams(location.search).get("topic")];
if (wantedTopic) contactForm.elements.topic.value = wantedTopic;
const contactSubmit = document.getElementById("contactSubmit");
const formStatus = document.getElementById("formStatus");

// Cloudflare Turnstile proves the sender is human; n8n verifies the token with the secret key.
// Site key is public by design. The *secret* key lives in n8n only, never here.
const TURNSTILE_SITE_KEY = "0x4AAAAAAFRuoSxKHJDUOrQf";
const turnstileBox = document.getElementById("turnstile");
let turnstileWidget = null;
let turnstileRequested = false;

function loadTurnstile() {
  if (!TURNSTILE_SITE_KEY || turnstileRequested) return;
  turnstileRequested = true;
  window.onTurnstileLoad = () => {
    turnstileWidget = window.turnstile.render(turnstileBox, {
      sitekey: TURNSTILE_SITE_KEY,
      theme: "dark",
      appearance: "interaction-only",
    });
  };
  const s = document.createElement("script");
  s.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit&onload=onTurnstileLoad";
  s.async = true;
  document.head.appendChild(s);
}

// Load it only when a visitor gets near the form, so it never slows down the first paint.
if (TURNSTILE_SITE_KEY) {
  new IntersectionObserver(([en], obs) => {
    if (en.isIntersecting) { loadTurnstile(); obs.disconnect(); }
  }, { rootMargin: "800px 0px" }).observe(contactForm);
  contactForm.addEventListener("focusin", loadTurnstile, { once: true });
}

const turnstileToken = () =>
  turnstileWidget !== null ? window.turnstile.getResponse(turnstileWidget) || "" : "";

function mailtoFor(f) {
  const company = f.get("company") ? `, ${f.get("company")}` : "";
  const subject = `${f.get("topic")} enquiry — ${f.get("name")}${company}`;
  const body = `${f.get("message")}\n\n${f.get("name")}${company} (${f.get("email")})`;
  return `mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

function setStatus(state, html) {
  formStatus.classList.remove("is-error", "is-success");
  if (state) formStatus.classList.add(state);
  formStatus.innerHTML = html;
}

// Clear the form but keep it on screen, with a confirmation under the button.
function showSuccess() {
  contactForm.reset();
  setStatus("is-success", "✓ Thanks, your enquiry has been received. We'll reply within one business day.");
}

contactForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  const f = new FormData(contactForm);

  // Bots fill the hidden field; pretend it worked and drop it.
  if (f.get("website")) { showSuccess(); return; }

  if (!CONTACT_WEBHOOK) { window.location.href = mailtoFor(f); return; }

  let token = "";
  if (TURNSTILE_SITE_KEY) {
    token = turnstileToken();
    if (!token) {
      // Fast typists can beat the check; give it up to ~10s before giving up.
      loadTurnstile();
      contactSubmit.disabled = true;
      setStatus(null, "Running a quick security check…");
      for (let i = 0; i < 40 && !token; i++) {
        await new Promise((r) => setTimeout(r, 250));
        token = turnstileToken();
      }
      contactSubmit.disabled = false;
      if (!token) {
        setStatus("is-error", `The security check didn't finish. Please try again, or <a href="${mailtoFor(f)}">email us directly</a>.`);
        return;
      }
    }
  }

  // Form-encoded keeps this a "simple" request, so the browser skips the CORS preflight.
  const payload = new URLSearchParams({
    name: f.get("name"),
    email: f.get("email"),
    company: f.get("company") || "",
    topic: f.get("topic"),
    message: f.get("message"),
    page: location.href,
    submittedAt: new Date().toISOString(),
    turnstileToken: token,
  });

  contactSubmit.disabled = true;
  contactSubmit.textContent = "Sending…";
  setStatus(null, "Sending your enquiry…");

  try {
    const res = await fetch(CONTACT_WEBHOOK, { method: "POST", body: payload });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    showSuccess();
  } catch {
    setStatus("is-error", `Couldn't send that. Please try again, or <a href="${mailtoFor(f)}">email us directly</a>.`);
  } finally {
    // Tokens are single-use: get a fresh one for the next submission.
    if (turnstileWidget !== null) window.turnstile.reset(turnstileWidget);
    contactSubmit.disabled = false;
    contactSubmit.textContent = "Send enquiry";
  }
});

// Underline the nav link for the section in view
const navAnchors = [...navLinks.querySelectorAll('a[href^="#"]:not(.btn)')];
const sections = navAnchors.map((a) => document.querySelector(a.getAttribute("href")));
function markActive() {
  let current = -1;
  sections.forEach((sec, i) => { if (sec && sec.getBoundingClientRect().top < window.innerHeight * 0.35) current = i; });
  navAnchors.forEach((a, i) => a.classList.toggle("active", i === current));
}
window.addEventListener("scroll", markActive, { passive: true });
markActive();
