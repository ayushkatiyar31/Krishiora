// Carry only the landing-page audience hint, never a redirect or account value.
export function audienceHint() {
  const value = new URLSearchParams(window.location.search).get("audience");
  return value === "farmer" || value === "retailer" ? "?audience=" + value : "";
}
