---
name: ui-verify
description: Check UI changes in a real browser through Claude in Chrome - dev server up, changed pages opened, light and dark theme, phone width, console errors, screenshots as evidence. Use after changing components/, non-API pages/, context/ or styles/, before reporting UI work as done.
---

# UI verify

## 1. Browser tools

Load the Claude in Chrome skill and use its `mcp__claude-in-chrome__*` tools. If they aren't available (for example a groupmate without the extension), don't fake it: report **"UI not verified in a browser"** and list the pages and states to check by hand.

## 2. Dev server

- Check `http://localhost:3000`. If it doesn't respond, start `npm run dev` in the background and wait until it does.
- Never stop a server the user started. Stop the one you started when you're done.

## 3. Pick the pages

Map each changed file to the routes that show it: `pages/x.tsx` is `/x`, and for components, grep who imports them. For admin pages, ask the user to log in to `/adminlogin` in Chrome once. Don't type credentials from `.env` yourself.

## 4. For each page (new tab)

- It renders with no Next.js error overlay, and the console has no new errors.
- The changed behavior matches the acceptance criteria. Click through the actual flow.
- Toggle the theme: readable in both light and dark.
- Resize to about 390×844: no horizontal scroll, and nav and buttons are usable.
- Take a screenshot of each checked state as evidence.

The app runs against the **shared** Supabase database. Browse read-only by default. Only add products, change the cart or place orders if the plan says so. Checkout also sends a real receipt email and lowers stock.

## 5. Report

One line per page: `✓/✗ <route> — <what was checked> — <console errors or "clean">`, plus anything you couldn't check and why.
