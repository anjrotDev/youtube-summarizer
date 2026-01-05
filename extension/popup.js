document.addEventListener("DOMContentLoaded", () => {
  const toggle = document.getElementById("chatToggle");
  const statusText = document.getElementById("statusText");

  chrome.storage.local.get("chatEnabled", data => {
    toggle.checked = data.chatEnabled;
    updateStatus(data.chatEnabled);
  });

  toggle.addEventListener("change", () => {
    const isEnabled = toggle.checked;
    chrome.storage.local.set({ chatEnabled: isEnabled }, () => {
      updateStatus(isEnabled);
    });
  });

  function updateStatus(enabled) {
    statusText.textContent = enabled ? "Chat is enabled" : "Chat is disabled";
  }
});
