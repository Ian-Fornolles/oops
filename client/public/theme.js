// Runs before the page is drawn, so the right colours show from the start. src/themes.ts does the rest.
document.documentElement.dataset.theme = localStorage.getItem("oops.theme") || "xp";
