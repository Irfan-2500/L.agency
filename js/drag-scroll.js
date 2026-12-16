/* Line ko ungli / mouse se pakad kar left-right khiskana (tabs, class, saal wali lines)
   Use: <div data-drag> ... </div>  — page load par apne aap lag jaata hai. */
(function(){
 function dragScroll(row){
  if (!row || row._drag) return; row._drag = 1;
  row.style.touchAction = "pan-x pan-y";   /* phone par ungli se browser khud smooth scroll kare */ row.style.cursor = "grab"; row.style.userSelect = "none"; row.style.webkitUserSelect = "none"; row.style.overscrollBehaviorX = "contain";
  var sx = 0, sl = 0, id = null, moved = false, vx = 0, lt = 0, lx = 0, raf = 0;
  row.addEventListener("pointerdown", function(e){ if (e.button > 0 || e.pointerType === "touch") return; cancelAnimationFrame(raf); id = e.pointerId; sx = lx = e.clientX; sl = row.scrollLeft; moved = false; vx = 0; lt = performance.now(); });
  row.addEventListener("pointermove", function(e){ if (e.pointerId !== id) return; var dx = e.clientX - sx;
   if (!moved && Math.abs(dx) > 6) { if (row.scrollWidth <= row.clientWidth + 2) { id = null; return; } moved = true; row.style.cursor = "grabbing"; try { row.setPointerCapture(id); } catch (_) {} }
   if (moved) { row.scrollLeft = sl - dx; var t = performance.now(); vx = (e.clientX - lx) / Math.max(1, t - lt); lx = e.clientX; lt = t; } });
  function end(e){ if (e.pointerId !== id) return; id = null; row.style.cursor = "grab";
   if (moved) { var v = -vx * 16; (function step(){ if (Math.abs(v) < .5) return; row.scrollLeft += v; v *= .92; raf = requestAnimationFrame(step); })(); } }
  row.addEventListener("pointerup", end); row.addEventListener("pointercancel", end);
  row.addEventListener("click", function(e){ if (moved) { e.preventDefault(); e.stopImmediatePropagation(); moved = false; } }, true);
  row.addEventListener("dragstart", function(e){ e.preventDefault(); });
  /* Aur options hain, ye dikhane ke liye: kinare par fade, aur phone par pehli baar halka sa khisak kar wapas */
  function more(){ var r = row.scrollWidth - row.clientWidth - row.scrollLeft > 4, l = row.scrollLeft > 4; row.setAttribute("data-more", (l ? "l" : "") + (r ? "r" : "")); }
  row.addEventListener("scroll", more, { passive: true }); window.addEventListener("resize", more);
  if (window.MutationObserver) new MutationObserver(more).observe(row, { childList: true, subtree: true });
  more(); setTimeout(more, 300);
  var nudged = 0; function nudge(){ if (nudged || row.scrollWidth <= row.clientWidth + 2 || !matchMedia("(pointer:coarse)").matches) return; nudged = 1;
   try { if (sessionStorage.getItem("ds_nudge")) return; sessionStorage.setItem("ds_nudge", 1); } catch (_) {}
   setTimeout(function(){ row.scrollTo({ left: 60, behavior: "smooth" }); setTimeout(function(){ row.scrollTo({ left: 0, behavior: "smooth" }); }, 650); }, 700); }
  setTimeout(nudge, 400);
 }
 if (!document.getElementById("ds-css")) { var st = document.createElement("style"); st.id = "ds-css";
  st.textContent = '[data-drag][data-more="r"]{-webkit-mask-image:linear-gradient(90deg,#000 82%,transparent);mask-image:linear-gradient(90deg,#000 82%,transparent)}'
   + '[data-drag][data-more="l"]{-webkit-mask-image:linear-gradient(90deg,transparent,#000 18%);mask-image:linear-gradient(90deg,transparent,#000 18%)}'
   + '[data-drag][data-more="lr"]{-webkit-mask-image:linear-gradient(90deg,transparent,#000 15%,#000 85%,transparent);mask-image:linear-gradient(90deg,transparent,#000 15%,#000 85%,transparent)}'
   + '[data-drag]{-webkit-overflow-scrolling:touch;scroll-behavior:auto}';
  (document.head || document.documentElement).appendChild(st); }
 window.dragScroll = dragScroll;
 function all(){ document.querySelectorAll("[data-drag]").forEach(dragScroll); }
 if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", all); else all();
})();
