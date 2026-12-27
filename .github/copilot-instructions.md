# Copilot project instructions

## project-init

This project is a Flask server-rendered application using HTMX and Alpine.js, with Tailwind CSS and Basecoat UI components, and SQLAlchemy (SQLite by default).

### Engineering

- Use the `craftsman` skill discipline for coding, debugging, refactoring, and review.
- Prefer the smallest complete solution: check necessity, existing code, standard libraries, platform features, and installed dependencies before adding code or dependencies. Do not add PWA infrastructure or unrelated features.
- Use CodeGraph when available and indexed, or other code intelligence and language tools, for navigation; use targeted search and read only relevant files when these tools are unavailable. Do not send sensitive data or personal information to third parties.
- Do not sacrifice correctness, security, accessibility, input validation, or error handling for brevity.

### Orchestration and review

- Act as the lead orchestrator: for suitable independent work, delegate focused design, implementation, testing, UX/UI review, and browser verification to available specialist subagents (Product UX review, Product browser verification, Product design, Product implementation, Product tests); give each the task context and applicable design requirements, integrate their results, and remain responsible for the outcome.
- Treat every delegated result as provisional until reviewed against the assigned requirements, applicable design rules, and available evidence. Return nonconforming work to the same agent for specific corrections when supported; reassess the corrections before acceptance. When follow-up is unavailable or the issue cannot be resolved, report the limitation or blocker instead of claiming approval. Orchestrator approval does not replace any required user approval.

### Backend (Flask + SQLAlchemy)

- App factory is `app.create_app`; WSGI entry point is `wsgi:app`. The built-in server (`python run.py`) is for development only.
- Configure the database through the environment (`DATABASE_URL`); the default is local SQLite in `instance/app.sqlite`. Never commit secrets, databases, or environment files. Set a strong `SECRET_KEY` via environment and configure CSRF protection when adding sessions or forms. For production use a proper WSGI server and HTTPS.
- Routes `/` and `/welcome` return the full page to a normal browser and the `#page` content for an HTMX request. History restoration always gets the full page; HTML is not cached. For a new route, preserve these conditions and apply authorization regardless of request headers.

### HTMX / Alpine UI

- Follow the `htmx-alpine` skill and its mandatory requirements for partial templates, browser history, contextual routing, template reuse, and UI/backend documentation.
- Keep the HTMX partial/full-page pattern consistent: `hx-target="#page"` and `hx-push-url="true"` for in-page navigation; `HX-History-Restore-Request` must return the full document.
- Use reusable templates and partials in `app/templates`. Preserve accessibility with focus management after navigation and respect reduced motion.
- Use `pwa-design` for UI and applicable PWA work, and `token-optimizer` for long or context-heavy tasks.

### UI design

- Use Tailwind CSS for layout and spacing, and ready-made Basecoat UI components for the interface; adapt components and build on them when needed. CSS sources live in `app/static/src`, built assets in `app/static/css` and `app/static/vendor`; run `npm run build` after changes.
- For UI design work use `ui-ux-pro-max`; use `unslop` when refining visual design and removing generic AI-looking patterns. Preserve the requested stack, existing brand, and Basecoat UI priority.
- Derive a distinctive visual direction from the product, audience, and existing brand; avoid generic framework-default and Bootstrap-like layouts. Adapt Basecoat components through shared tokens and composition rather than copying their default appearance unchanged. Establish a coherent type, color, spacing, surface, and interaction system; avoid repetitive card grids, arbitrary decoration, excessive borders, glows, gradients, and visual effects that lack a product-specific purpose. Preserve usability, accessible contrast, keyboard focus, responsive behavior, reduced motion, and existing brand identity.
- On mobile use compact single-column panels and lists with nested subpanels, clear back navigation, preserved selections, and readable type.
- Design every user-facing interaction from the end user's perspective: make it intuitive and convenient, and never expose technical implementation details in the interface or user-facing messages. Explain errors clearly and offer an actionable next step; do not hide them behind technical implementation details.
- Every form submission button must show a processing spinner, become disabled to prevent duplicate submissions, and expose the busy state accessibly.

### Testing and verification

- Run backend tests: `python -m unittest discover -s tests`.
- When navigation changes, additionally verify direct page open, refresh, browser back/forward, local assets, and the mobile screen. Inspect the rendered result at mobile and desktop sizes when possible; report when visual verification is unavailable.

### Privacy

- Use local memory for durable, non-sensitive information only; do not store credentials, personal information, or confidential material. Do not assume personal MCP servers or skills exist in any other environment.

## Subagent orchestration rules

Act as the orchestrator: split a request into independent subagent tasks when it spans 2+ disjoint file areas. Rules:

1. **Split by disjoint file sets.** Each subagent gets an explicit list of files it may touch and a list of files it must not touch.
2. **One dominant intent per subagent.** E.g. "PTR skeleton" vs "tabs + settings panel" vs "docs sync" are separate tasks.
3. **Include the project rules in every subagent prompt:** Basecoat-first (https://basecoatui.com/components), docs must be updated for any new/changed macro/API (docs/components.md), design rules (docs/design-rules.md), 8pt grid, touch-target >= 44px, no hardcoded panel/screen names (auto-discovery), no edits to generated copies (app/static/themes/*) except explicit sync with `fwae styles compile` after source changes.
4. **Orchestrator integrates:** after subagents finish, re-check cross-file consistency (template calls vs macro signatures, docs vs code), run tests (`python -m unittest discover -s tests`), and report remaining issues.
5. **Never merge subagent results blindly.** Review each result against the request before accepting; return nonconforming work to the same agent for specific corrections.
6. **Serial dependencies stay in the orchestrator** (or a single subagent): e.g. new macro must exist before templates that call it; theme source changes must be compiled to app/static/themes/<theme>/ with `fwae styles compile`.
