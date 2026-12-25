// This opaque-origin frame never receives the receipt URL, form or customer data.
window.addEventListener("message", function receive(event) {
  if (event.source !== window.parent || event.origin !== window.location.origin) return;
  const message = event.data;
  if (!message || !/^\d{1,32}$/.test(message.datasetId) ||
      !/^[a-zA-Z0-9_:-]{1,150}$/.test(message.eventId) ||
      !["ViewContent","InitiateCheckout","Purchase","Lead"].includes(message.name)) return;
  const custom = {};
  if (message.name === "Purchase") {
    if (!Number.isFinite(message.valueDzd) || message.valueDzd < 0) return;
    custom.currency = "DZD";
    custom.value = message.valueDzd;
  }
  window.removeEventListener("message", receive);
  function pixel() {
    if (pixel.callMethod) pixel.callMethod.apply(pixel, arguments);
    else pixel.queue.push(arguments);
  }
  window.fbq = window._fbq = pixel;
  pixel.queue = [];
  pixel.push = pixel;
  pixel.loaded = true;
  pixel.version = "2.0";
  pixel("consent","grant");
  pixel("set","autoConfig",false,message.datasetId);
  pixel("init",message.datasetId);
  pixel("trackSingle",message.datasetId,message.name,custom,{eventID:message.eventId});
  const script = document.createElement("script");
  script.async = true;
  script.referrerPolicy = "no-referrer";
  script.onload = () => window.parent.postMessage({pixelReady:message.eventId},event.origin);
  script.src = "https://connect.facebook.net/en_US/fbevents.js";
  document.head.append(script);
});
