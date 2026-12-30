(function () {
  try {
    var modeKey = "wattwise-theme-mode";
    var themeKey = "wattwise-theme";
    var storedMode = window.localStorage.getItem(modeKey);
    var mode =
      storedMode === "light" || storedMode === "dark" || storedMode === "auto"
        ? storedMode
        : "auto";
    var hour = new Date().getHours();
    var theme =
      mode === "light" || mode === "dark"
        ? mode
        : hour >= 6 && hour < 18
          ? "light"
          : "dark";
    var root = document.documentElement;
    root.dataset.theme = theme;
    root.dataset.themeMode = mode;
    root.classList.remove("light", "dark");
    root.classList.add(theme);
    window.localStorage.setItem(themeKey, theme);
    document.cookie =
      themeKey + "=" + theme + "; path=/; max-age=31536000; samesite=lax";
    document.cookie =
      modeKey + "=" + mode + "; path=/; max-age=31536000; samesite=lax";

    if (window.location.pathname === "/") {
      if ("scrollRestoration" in window.history) {
        window.history.scrollRestoration = "manual";
      }
      if (window.location.hash) {
        window.history.replaceState(
          null,
          "",
          window.location.pathname + window.location.search,
        );
      }
      window.scrollTo(0, 0);
    }
  } catch {
    // Ignore storage or cookie errors
  }
})();
