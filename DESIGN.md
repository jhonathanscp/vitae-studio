---
version: alpha
name: Vitae Studio Design System
description: Clean, high-contrast workspace and A4 document builder design tokens for Vitae Studio.
colors:
  primary: "#7C3AED"
  primary-hover: "#6D28D9"
  secondary: "#0F172A"
  tertiary: "#10B981"
  neutral: "#F8FAFC"
  surface: "#FFFFFF"
  on-surface: "#0F172A"
  text-secondary: "#475569"
  border: "#E2E8F0"
  error: "#EF4444"
  success: "#16A34A"
typography:
  headline-lg:
    fontFamily: Inter
    fontSize: 20px
    fontWeight: 700
    lineHeight: 1.25
    letterSpacing: -0.01em
  headline-md:
    fontFamily: Inter
    fontSize: 16px
    fontWeight: 600
    lineHeight: 1.35
  body-md:
    fontFamily: Inter
    fontSize: 14px
    fontWeight: 400
    lineHeight: 1.5
  label-sm:
    fontFamily: Inter
    fontSize: 12px
    fontWeight: 600
    lineHeight: 1.2
    letterSpacing: 0.04em
rounded:
  sm: 6px
  md: 8px
  lg: 14px
  full: 9999px
spacing:
  xs: 6px
  sm: 12px
  md: 16px
  lg: 24px
  xl: 28px
components:
  modal-card:
    backgroundColor: "{colors.surface}"
    rounded: "{rounded.lg}"
    padding: "{spacing.xl}"
  dropzone-area:
    backgroundColor: "{colors.neutral}"
    rounded: "{rounded.md}"
    padding: "{spacing.lg}"
---

# Vitae Studio — Design Source of Truth

## Overview
Vitae Studio is a focused, distraction-free professional resume studio combining a split-pane editor with a live A4 WYSIWYG preview and AI-powered tailoring/extraction modals.

## Colors
- **Surface (`#FFFFFF` / Dark `#1E293B`):** Crisp elevated cards and modals.
- **Primary (`#7C3AED`, hover `#6D28D9`):** Roxo oficial do produto para o chrome da interface
  (botões, foco, badges). Implementado como tokens semânticos em
  `web/src/styles/tokens.css` (`--brand`, `--bg-canvas/surface/elevated/subtle`,
  `--border-subtle/strong`, raios `10/12/16`, sombras tingidas). A cor de destaque
  **da folha A4** continua sendo o `accentColor` escolhido pelo usuário no tema.
- **Semantic Feedback (`#16A34A` / `#EF4444`):** Clear validation states for file parsing, ATS checks, and AI status indicators.

## Typography
- **UI Workspace:** `Inter` with clear hierarchy between uppercase micro-labels (`12px`, `600` weight) and readable form controls (`14px`).

## Layout
- **Split Workspace:** Resizable left form editor + centered A4 print preview sheet, with focused modal dialogs (`480px–520px` max width) for AI workflows.

## Elevation & Depth
- Layered shadows (`--shadow-lg`) with `1px solid var(--db-border)` framing for modals and interactive dropzones.

## Shapes
- `6px` for buttons and inputs, `8px–10px` for inner cards and dropzones, `14px` for modal containers.

## Components
- **Resume Upload Dropzone:** Interactive drag-and-drop container with dashed border, tactile hover/drag-active states, file metadata badge, and step-by-step progress bar.
- **Resume Switcher (`components/ui/resume-switcher/`):** Custom navbar dropdown (never a native `<select>`) sharing the semantic tokens in `web/src/styles/tokens.css` — 40px trigger on `--bg-subtle` with brand-soft document icon, count badge and rotating chevron (hover `--border-strong`, open/focus `--brand` + `--brand-ring`); elevated blur panel (`--radius-card`, `--shadow-lg`) with uppercase micro-label header, active item on `--brand-soft` with check + `Principal` tag, per-item delete in `--danger`/`--danger-bg` (confirmation via the app Modal; the last remaining resume cannot be deleted), arrow-key navigation, and a `--brand-soft` "Novo currículo" footer action. Touch targets ≥44px below 1024px.

- **Auth Screen (`features/auth/components/auth-screen.component.tsx`, Tailwind v4 buildado):** the one intentionally dark surface — obsidian `--color-brand-obsidian` (`#06080F`, defined in `web/src/styles/tailwind.css` `@theme` alongside `--color-brand-violet`/`--color-brand-indigo`) with a 24px dot grid and blurred violet/indigo spotlights. Mobile-first: compact brand bar, hero ("Seu próximo passo, em uma página."), glass mini-resume preview with `Ajustado para 1 página (A4)` + `96% ATS` chips, then a glass auth card (`bg-white/[0.03]`, `backdrop-blur-xl`, `rounded-2xl`) with sliding-pill Entrar/Criar conta tabs, icon inputs on `bg-black/25`, show/hide password, violet→indigo gradient CTA with glow, and inline error states (`border-red-500/30 bg-red-500/5 text-red-400`, `animate-auth-pop`). At ≥1024px it becomes a split view (hero + benefits left, auth card right). The screen owns its scroll (`h-dvh overflow-y-auto`) because `body` is `overflow:hidden`; it stays `no-print` and never leaks into the A4 sheet. No password-reset flow exists in the API yet — "Esqueceu a senha?" shows an honest inline notice instead of a dead link.
## Do's and Don'ts
- **Do** reuse existing CSS custom properties (`--db-card-bg`, `--db-border`, `--db-text-primary`, `--db-input-bg`) so light and dark mode work seamlessly.
- **Don't** auto-overwrite user resume fields without explicit confirmation in the modal after extraction completes.
