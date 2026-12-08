---
name: ui-verify
description: Check UI changes in a real browser through Claude in Chrome - dev server up, changed pages opened, light and dark theme, phone width, console errors, screenshots as evidence. Use after changing components/, non-API pages/, context/ or styles/, before reporting UI work as done.
---

# UI verify

## 1. Browser tools

Load the Claude in Chrome skill and use its `mcp__claude-in-chrome__*` tools. If they aren't available (for example a groupmate without the extension), don't fake it: report **"UI not verified in a browser"** and list the pages and states to check by hand.

## 2. Dev server

- Check that the dev server serves **this** app: `curl -s -o /dev/null -w "%{http_code}" http://localhost:3000/tops` gives `200`. If nothing responds, start `npm run dev` in the background and wait until it does.
- If port 3000 answers but every route 404s, another project holds it. Don't stop that server: run `npm run dev -- -p 3001` and use 3001.
- Never stop a server the user started. Stop the one you started when you're done, then check the port is free (`netstat -ano | grep :3001`): on Windows, stopping the `npm run dev` task can leave `next dev` running. If it is your leftover (its start time matches), stop that PID.

## 3. Pick the pages

Map each changed file to the routes that show it: `pages/x.tsx` is `/x`, and for components, grep who imports them. For admin pages, ask the user to log in to `/adminlogin` in Chrome once. Don't type credentials from `.env` yourself.

## 4. For each page (new tab)

- **Shopper pass first:** act as a real shopper with little or no technical knowledge and a goal (find a dress in your size, buy it, check your order). Use only what's on screen, no scripts. Note in plain words where they hesitate, misread or get stuck, and put these notes first in the report. Then do the technical checks below to explain why.
- It renders with no Next.js error overlay, and the console has no new errors.
- The changed behavior matches the acceptance criteria. Click through the actual flow.
- Feedback that appears after a tap (an error, a success message) must not move the control that was tapped: check its position before and after. Put the message below the button, not above it.
- A message that depends on who is signed in or on loaded data ("Sign in", "empty", 0) must not show while that is still loading. A local server hides this: delay the request (for example by wrapping `fetch` in the page) and look again.
- Every form control's accessible name includes its label, not only its value. Read it in the accessibility tree (`read_page`), custom controls too (a button that acts as a select): counting unlabeled `<input>`s misses those.
- Toggle the theme: readable in both light and dark.
- Phone sizes, portrait 390×844 **and** landscape 844×390: no horizontal scroll, nav and buttons are usable, and anything that depends on the screen size (content below the fold, modals, fixed elements) still works. Don't call it "not reproducible" after trying desktop only. See "Phone width" below.
- Take a screenshot of each checked state as evidence.

### Phone width

`resize_window` can report success and change nothing (for example on a maximized window). Check `window.innerWidth` afterwards. If it didn't change, load the page in a same-origin iframe instead. Media queries follow the iframe's width:

```js
// Run in a tab that is already on the app's origin (e.g. http://localhost:3000/).
document.documentElement.innerHTML =
  '<body style="margin:0"><iframe id=f1 src="/tops" style="width:390px;height:844px;border:0"></iframe></body>';
```

Inspect it through `f1.contentDocument` / `f1.contentWindow`, and screenshot it with `zoom` on that region. Several iframes side by side compare routes or themes in one shot.

`document.documentElement.scrollWidth` misses overflow inside a `position: fixed` header, so also check that no visible header control has `getBoundingClientRect().right` past the width.

The app runs against the **shared** Supabase database. Browse read-only by default. Only add products, change the cart or place orders if the plan says so. Checkout also sends a real receipt email and lowers stock.

## 5. Report

One line per page: `✓/✗ <route> — <what was checked> — <console errors or "clean">`, plus anything you couldn't check and why.
