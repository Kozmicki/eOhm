const loginForm = document.querySelector("#login-form");
const bootstrapForm = document.querySelector("#bootstrap-form");
const message = document.querySelector("#auth-message");
const bootstrapDetails = document.querySelector("#bootstrap-details");

async function updateBootstrapVisibility() {
  if (!bootstrapDetails) return;
  try {
    const response = await fetch("/api/auth/bootstrap-status", { credentials: "same-origin" });
    if (!response.ok) throw new Error("Nije moguće provjeriti inicijalizaciju administratora.");
    const data = await response.json();
    bootstrapDetails.hidden = Boolean(data.hasAdministrator);
  } catch (error) {
    bootstrapDetails.hidden = true;
  }
}

updateBootstrapVisibility();

function showMessage(text, type = "danger") {
  if (!message) return;
  message.className = `alert alert-${type}`;
  message.textContent = text;
  message.hidden = false;
}

loginForm?.addEventListener("submit", async (event) => {
  event.preventDefault();
  const body = Object.fromEntries(new FormData(loginForm));
  try {
    const result = await ErpApi.post("/api/auth/login", body);
    ErpApi.resetCsrf();
    window.location.href = result.user?.role === "radnik" ? "/klijenti" : "/nadzorna-ploca";
  } catch (error) {
    showMessage(error.message);
  }
});

bootstrapForm?.addEventListener("submit", async (event) => {
  event.preventDefault();
  const body = Object.fromEntries(new FormData(bootstrapForm));
  try {
    await ErpApi.post("/api/auth/bootstrap-admin", body);
    showMessage("Administrator je kreiran. Sada se možete prijaviti.", "success");
    bootstrapForm.reset();
    bootstrapDetails.hidden = true;
  } catch (error) {
    showMessage(error.message);
  }
});
