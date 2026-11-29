const address = new URL(location.href);
if (address.hash.startsWith("#scene=") || address.searchParams.has("decor")) {
  const studio = new URL("./apps/studio/", address);
  studio.search = address.search;
  studio.hash = address.hash;
  location.replace(studio.href);
} else {
  if(import.meta.env.PROD&&"serviceWorker" in navigator){
    window.addEventListener("load",()=>{void navigator.serviceWorker.register("./sw.js",{updateViaCache:"none"}).catch(()=>{});},{once:true});
  }
  void import("./main.ts").catch(() => {
    const status = document.getElementById("status");
    if (status) status.textContent = "Jelly World n’a pas pu se charger. Recharge la page pour réessayer.";
  });
}
