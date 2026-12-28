<script setup>
import { CindorProvider, CindorSelect } from "cindor-ui-vue";
const route = useRoute();
const themePreference = ref("system");
const resolvedTheme = ref("light");
let systemTheme;

function applyTheme() {
  resolvedTheme.value = themePreference.value === "system"
    ? (systemTheme?.matches ? "dark" : "light")
    : themePreference.value;
  document.documentElement.dataset.theme = resolvedTheme.value;
}

onMounted(() => {
  systemTheme = window.matchMedia("(prefers-color-scheme: dark)");
  try {
    const saved = localStorage.getItem("network-dashboard:theme:v1");
    if (["system", "light", "dark"].includes(saved)) themePreference.value = saved;
  } catch { /* Theme switching still works when storage is unavailable. */ }
  applyTheme();
  systemTheme.addEventListener("change", applyTheme);
});
onBeforeUnmount(() => systemTheme?.removeEventListener("change", applyTheme));
watch(themePreference, (value) => {
  try { localStorage.setItem("network-dashboard:theme:v1", value); } catch {}
  applyTheme();
});
const navItems = [
  { label: "Device inventory", to: "/", icon: "grid" },
  { label: "Reserved ranges", to: "/reserved-ranges", icon: "layers" },
  { label: "Network", to: "/network", icon: "network" },
];

useHead({
  htmlAttrs: { lang: "en" },
  titleTemplate: (title) =>
    title ? `${title} · Network Dashboard` : "Network Dashboard",
  meta: [
    { name: "theme-color", content: "#142722" },
    {
      name: "color-scheme",
      // The blocking theme.js script needs this element before Vue hydrates.
      tagPriority: 20,
      content: () => themePreference.value === "system" ? "light dark" : themePreference.value,
    },
  ],
  link: [
    { rel: "icon", type: "image/x-icon", sizes: "16x16 32x32 48x48", href: "/favicon.ico?v=2" },
    { rel: "icon", type: "image/svg+xml", sizes: "any", href: "/favicon.svg?v=2" },
    { rel: "apple-touch-icon", sizes: "180x180", href: "/apple-touch-icon.png" },
  ],
  script: [{ src: "/theme.js" }],
});
</script>
<template>
  <CindorProvider class="app-provider" :theme="resolvedTheme" theme-family="default">
    <NuxtLoadingIndicator :throttle="0" color="var(--accent)" :height="3" />
    <a class="skip-link" href="#main-content">Skip to content</a>
    <div class="workspace">
      <aside class="app-sidebar">
        <NuxtLink to="/" class="brand" aria-label="Network Dashboard home">
          <span class="brand-mark"><AppIcon name="network" :size="24" /></span>
          <span>network</span>
        </NuxtLink>
        <nav aria-label="Main navigation" class="main-nav">
          <NuxtLink
            v-for="item in navItems"
            :key="item.to"
            :to="item.to"
            :class="{
              active:
                item.to === '/'
                  ? route.path === '/' || route.path === '/cleanup' || route.path.startsWith('/devices/')
                  : route.path === item.to,
            }"
            :aria-current="route.path === item.to ? 'page' : undefined"
          >
            <AppIcon :name="item.icon" :size="19" />{{ item.label }}
          </NuxtLink>
        </nav>
        <label class="theme-control">
          <span>Appearance</span>
          <CindorSelect v-model="themePreference" aria-label="Color theme">
            <option value="system">System</option>
            <option value="light">Light</option>
            <option value="dark">Dark</option>
          </CindorSelect>
        </label>
      </aside>
      <div class="workspace-body">
        <main id="main-content" class="page-shell" tabindex="-1">
          <NuxtPage />
        </main>
      </div>
    </div>
  </CindorProvider>
</template>
<style>
html {
  font-size: 14px;
  color-scheme: light dark;
  background: light-dark(#f5f7fa, #0e151e);
}
html[data-theme="dark"] { color-scheme: dark; }
html[data-theme="light"] { color-scheme: light; }
* {
  box-sizing: border-box;
}
body {
  margin: 0;
}
.app-provider {
  display: block;
  min-height: 100vh;
  color: var(--fg);
  font-family: "Mona Sans", system-ui, sans-serif;
  --bg: #f5f7fa;
  --surface: #f5f7fa;
  --surface-raised: #fff;
  --surface-inverse: #142722;
  --fg: #182637;
  --fg-muted: #58697b;
  --fg-subtle: #5e6f81;
  --fg-faint: #607081;
  --border: #d9e1ea;
  --border-strong: #a8b7c6;
  --border-muted: #e1e7ed;
  --border-hairline: #e1e7ed;
  --accent: #096b62;
  --accent-hover: #07594f;
  --accent-press: #06493f;
  --accent-muted: #dcf2ed;
  --accent-fg: #fff;
  --success: #096b62;
  --danger: #b42947;
  --radius-sm: 6px;
  --radius-md: 8px;
  --radius-lg: 12px;
  --panel-gap: 16px;
  --panel-padding: clamp(14px, 1.6vw, 22px);
  --panel-shadow: 0 2px 5px rgb(16 34 55 / 4%);
  --theme-text: var(--fg);
  --theme-muted: var(--fg-muted);
  --theme-raised: var(--surface-raised);
  --theme-subtle: var(--surface);
  --theme-border: var(--border-muted);
  --theme-success: var(--success);
  --theme-success-bg: var(--accent-muted);
  --theme-warning: #915200;
  --theme-danger: var(--danger);
  --text-base: 14px;
  --text-md: 15px;
  --text-lg: 18px;
  --text-xl: 22px;
  --text-2xl: 28px;
  --text-3xl: 34px;
  --text-4xl: 36px;
  --text-helper-size: 12px;
  --ui-border: var(--border);
  --ui-text-muted: var(--fg-muted);
  --ui-surface: var(--surface-raised);
  --ui-surface-subtle: var(--surface);
}
html[data-theme="dark"] .app-provider {
  --bg: #0e151e;
  --surface: #111b26;
  --surface-raised: #16212e;
  --surface-inverse: #eff5ff;
  --fg: #eff5ff;
  --fg-muted: #b2bfd0;
  --fg-subtle: #adbcce;
  --fg-faint: #9aaec4;
  --border: #344659;
  --border-strong: #576d85;
  --border-muted: #2b3b4e;
  --border-hairline: #2b3b4e;
  --accent: #65d6c6;
  --accent-hover: #83eadb;
  --accent-press: #a4f1e5;
  --accent-muted: #143c39;
  --accent-fg: #102b29;
  --success: #65d6c6;
  --danger: #ff94a3;
  --theme-warning: #f4be89;
  --theme-warning-bg: #443322;
  --theme-info: #acc7ff;
  --theme-info-bg: #263952;
}
.theme-control {
  margin-top: auto;
  padding: 24px 12px 4px;
  display: grid;
  gap: 8px;
  font-size: 12px;
}
.theme-control cindor-select {
  --cindor-field-inline-size: 100%;
  color-scheme: inherit;
}
.theme-control cindor-select::part(control) {
  width: 100%;
  min-height: 40px;
  padding: 8px 42px 8px 10px;
  border: 1px solid var(--border);
  border-radius: 7px;
  background: var(--surface);
  color: var(--fg);
  color-scheme: inherit;
}
.theme-control cindor-select::part(icon) {
  color: var(--fg-muted);
}
/* Keep caret placement and text clearance consistent in every dropdown. */
cindor-select::part(icon) {
  inset-inline-end: 14px;
}
cindor-select::part(control) {
  padding-inline-end: 42px;
}
button,
input,
select,
textarea {
  font: inherit;
}
button,
a,
input,
select {
  -webkit-tap-highlight-color: transparent;
}
button {
  cursor: pointer;
}
button:disabled {
  cursor: default;
  opacity: 0.5;
}
a {
  color: inherit;
  text-decoration: none;
}
button,
a,
input,
select,
textarea {
  outline-offset: 4px;
}
:focus-visible {
  outline: 2px solid var(--theme-success, #168765);
}
.workspace {
  display: grid;
  grid-template-columns: 192px minmax(0, 1fr);
  min-height: 100vh;
  background: var(--bg);
}
.app-sidebar {
  position: sticky;
  top: 0;
  height: 100vh;
  display: flex;
  flex-direction: column;
  padding: 24px 12px 14px;
  overflow-y: auto;
  border-right: 1px solid var(--border-muted);
  background: var(--surface-raised);
  color: var(--fg-muted);
}
.brand {
  display: flex;
  gap: 10px;
  align-items: center;
  padding: 0 10px;
  font-size: 22px;
  font-weight: 650;
  letter-spacing: -1px;
  color: var(--fg);
}
.brand-mark {
  display: grid;
  place-items: center;
  height: 33px;
  width: 33px;
  background: var(--accent);
  border-radius: 10px;
  color: var(--accent-fg);
}

.main-nav {
  margin-top: 28px;
  display: grid;
  gap: 6px;
}
.main-nav a {
  display: flex;
  align-items: center;
  gap: 9px;
  padding: 12px 9px;
  font-weight: 550;
  border-radius: 8px;
  font-size: 13px;
  transition: background 0.16s;
}
.main-nav a:hover {
  background: var(--surface);
  color: var(--fg);
}
.main-nav a.active {
  background: var(--accent-muted);
  color: var(--accent);
}

.workspace-body {
  min-width: 0;
  display: flex;
  flex-direction: column;
}

.page-shell {
  padding: clamp(20px, 2.2vw, 36px);
  max-width: 1600px;
  width: 100%;
  margin: 0 auto;
  flex: 1;
}

.skip-link {
  position: fixed;
  z-index: 100;
  top: -60px;
  left: 20px;
  padding: 12px 20px;
  background: var(--theme-raised, white);
  color: var(--theme-success, #096b62);
}
.skip-link:focus {
  top: 10px;
}
.ui-button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  min-height: 38px;
  padding: 9px 14px;
  border: 1px solid var(--theme-border, #dce5df);
  border-radius: 7px;
  background: var(--theme-raised, white);
  color: var(--theme-muted, #45564c);
  font-size: 12px;
  font-weight: 550;
  transition:
    background 0.15s,
    border-color 0.15s;
  white-space: nowrap;
}
.ui-button:hover {
  border-color: var(--theme-border, #98b7a7);
  background: var(--theme-success-bg, #f3f9f5);
}
.ui-button.primary {
  background: var(--accent);
  color: var(--accent-fg);
  border-color: var(--accent);
}
.ui-button.primary:hover { background: var(--accent-hover); }
.ui-button.quiet {
  border-color: transparent;
  background: transparent;
}
.ui-button.icon-only {
  width: 36px;
  padding: 8px;
}
.muted {
  color: var(--fg-muted);
}
.native-select {
  width: 100%;
  min-width: 0;
  min-height: 44px;
  padding: 10px 12px;
  border: 1px solid var(--border-muted);
  border-radius: 8px;
  color: var(--fg);
  background: var(--theme-subtle, #f5f7fa);
  font-size: 14px;
}
.mono {
  font-family: var(--font-mono);
  font-size: 11px;
  font-weight: 400;
  letter-spacing: -0.3px;
}
.eyebrow {
  display: block;
  font-size: 9px;
  letter-spacing: 1.7px;
  font-weight: 600;
  text-transform: uppercase;
  color: var(--theme-muted, #6c7d73);
  margin-bottom: 9px;
}
.page-heading {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 20px;
}
.page-heading h1 {
  margin: 0;
  font-size: clamp(24px, 2vw, 29px);
  font-weight: 600;
  letter-spacing: -1.1px;
}

.heading-actions {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
}
.surface {
  background: var(--theme-raised, #fff);
  border: 1px solid var(--theme-border, #e1e8e3);
  border-radius: 12px;
  box-shadow: var(--panel-shadow);
  min-width: 0;
}
.sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  padding: 0;
  margin: -1px;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
  white-space: nowrap;
  border: 0;
}
cindor-card {
  --shadow-sm: 0 3px 8px #243e2a03;
}
cindor-page-header {
  margin-bottom: 6px;
}
.editor-card,
.detail-section,
.sidebar-card,
.ip-card,
.panel {
  box-shadow: var(--panel-shadow);
  border-radius: 12px;
}
@media (min-width: 1800px) {
  .page-shell {
    padding: 36px;
  }
}
@media (max-width: 1100px) {
  .workspace {
    grid-template-columns: 190px minmax(0, 1fr);
  }
  .app-sidebar {
    padding-inline: 12px;
  }
  .page-shell {
    padding: 28px 22px;
  }

}
@media (max-width: 760px) {
  .theme-control {
    grid-area: 1 / 2;
    width: 120px;
    margin-top: 0;
    padding: 0;
    display: flex;
    align-items: center;
    gap: 12px;
  }
  .theme-control span { position:absolute; clip-path:inset(50%); }

  .workspace {
    display: block;
  }
  .app-sidebar {
    position: relative;
    height: auto;
    display: grid;
    grid-template-columns: 1fr auto;
    padding: 10px 12px;
    gap: 10px;
    overflow: visible;
    border: 0;
    border-bottom: 1px solid var(--border-muted);
  }
  .brand {
    font-size: 22px;
    padding: 0;
  }
  .main-nav {
    grid-column: 1 / -1;
    margin-top: 0;
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
  }
  .main-nav a {
    flex: 1 1 auto;
    padding: 10px 6px;
    justify-content: center;
  }

  .page-shell {
    padding: 16px 12px;
  }
  .page-heading {
    align-items: flex-start;
    flex-direction: column;
    gap: 10px;
  }

  .page-heading h1 {
    font-size: 24px;
  }
}
@media (max-width: 490px) {
  .main-nav a svg { display: none; }
  .main-nav { gap: 2px; }
  .main-nav a { font-size: 12px; padding-inline: 3px; }
}
@media (pointer: coarse) {
  .ui-button, .main-nav a { min-height: 44px; }
}
@media (prefers-reduced-motion: reduce) {
  *,
  *::before,
  *::after {
    animation: none !important;
    transition: none !important;
    scroll-behavior: auto !important;
  }
}
</style>
