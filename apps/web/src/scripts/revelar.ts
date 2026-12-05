import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";

gsap.registerPlugin(ScrollTrigger);

const menosMovimiento = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

if (!menosMovimiento) {
  const desde = { opacity: 0, y: 32 };
  const hasta = { opacity: 1, y: 0, duration: 0.9, ease: "power3.out", clearProps: "opacity,transform" };

  gsap.utils.toArray<HTMLElement>("[data-revelar]").forEach((el) => {
    gsap.fromTo(el, desde, {
      ...hasta,
      scrollTrigger: { trigger: el, start: "top 85%", once: true },
    });
  });

  gsap.utils.toArray<HTMLElement>("[data-revelar-hijos]").forEach((padre) => {
    gsap.fromTo(padre.children, desde, {
      ...hasta,
      stagger: 0.12,
      scrollTrigger: { trigger: padre, start: "top 85%", once: true },
    });
  });
}