<script setup>
defineProps({
  name: { type: String, default: "grid" },
  size: { type: [Number, String], default: 20 },
});
const paths = {
  switch: "M2 6h20v12H2z M6 12h1m4 0h1m4 0h1",
  wifi: "M2 8Q12 -1 22 8M5 12Q12 5 19 12M8 16Q12 12 16 16M12 20h.1",
  server: "M3 3h18v7H3zM3 14h18v7H3zM6 6h1m-1 11h1",
  screen: "M2 4h20v14H2zM8 21h8M12 18v3",
  phone: "M6 2h12v20H6z M11 18h2",
  printer: "M6 9V3h12v6M6 17H2V9h20v8h-4M6 14h12v7H6z",
  filters: "M3 7h3m4 0h11M3 17h11m4 0h3M6 5h4v4H6zM14 15h4v4h-4z",
  grid: "M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z",
  network: "M9 3h6v6H9z M3 16h6v5H3z M15 16h6v5h-6z M12 9v4 M6 16v-3h12v3",
  device: "M4 3h16v14H4z M8 21h8 M12 17v4 M8 7h8 M8 11h4",
  search: "M21 21l-5-5 M18 10a8 8 0 1 1-16 0 8 8 0 0 1 16 0",
  plus: "M12 5v14 M5 12h14",
  refresh:
    "M20 7v5h-5 M4 17v-5h5 M6 6a8 8 0 0 1 13 2l1 4 M4 12l1 4a8 8 0 0 0 13 2",
  arrow: "M5 12h14 M13 6l6 6-6 6",
  chevron: "M9 5l7 7-7 7",
  pulse: "M2 12h5l3-8 4 16 3-8h5",
  check: "M5 12l4 4L19 6",
  warning: "M12 3L2 21h20L12 3z M12 9v5 M12 17v.1",
  layers: "M12 3L2 8l10 5 10-5-10-5z M2 12l10 5 10-5 M2 16l10 5 10-5",
  close: "M6 6l12 12 M6 18L18 6",
  globe:
    "M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0 M3 12h18 M12 3c-5 5-5 13 0 18 M12 3c5 5 5 13 0 18",
};
</script>
<template>
  <svg
    :width="size"
    :height="size"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    stroke-width="1.65"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
  >
    <path :d="paths[name] || paths.grid" />
  </svg>
</template>
