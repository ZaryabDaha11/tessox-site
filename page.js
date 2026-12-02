// Shared script for Tessox inner pages (service pages): frame protection and the mobile menu only.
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
