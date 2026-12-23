import { useId, type CSSProperties, type PointerEvent } from "react";

const faces = [
  ["#9ceeff","#55bafa","#5182ed","M50 5C62 5 69 13 73 24C87 27 96 36 96 50S87 73 74 76C70 88 62 95 50 95S30 88 26 76C13 73 4 64 4 50S13 27 27 24C31 13 38 5 50 5Z"],
  ["#bcf99b","#59e3af","#24b1a7","M37 13Q50 -1 63 13L73 25Q99 27 94 48L83 66Q87 97 63 90L50 84L37 90Q13 97 17 66L6 48Q1 27 27 25Z"],
  ["#fffaff","#dcdcff","#a29af0","M10 52C10 -8 90 -8 90 52V80Q89 99 72 88Q63 80 55 89Q50 94 44 89Q37 80 28 88Q10 99 10 80Z"],
  ["#ffdbed","#ff96ba","#da72c1","M7 48C7 16 17 8 50 8S93 16 93 48S84 91 50 91S7 80 7 48Z"],
  ["#fff8a5","#ffcf41","#ff9c28","M49 17C40 14 35 7 40 5C43 3 49 7 52 11C55 3 65 2 65 8C65 12 60 15 57 17C78 20 91 37 92 58C94 81 77 93 50 93C23 93 6 81 8 58C9 36 25 18 49 17Z"],
];

function hop(node: HTMLSpanElement) {
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const sign = Number(node.dataset.side);
  const body = node.querySelector("svg")!;
  const shadow = node.querySelector(".face-shadow")!;
  const eyes = node.querySelector(".face-expression")!;
  for (const el of [body, shadow, eyes]) el.getAnimations().forEach(a => a.cancel());
  const duration = 820;
  body.animate([
    { offset: 0, transform: "none" },
    { offset: .14, transform: "scale(1.17,.75)", easing: "ease-out" },
    { offset: .23, transform: "translateY(-18%) scale(.9,1.13)" },
    { offset: .41, transform: `translateY(-32%) rotate(${sign*10}deg) scale(1.03,.98)`, easing: "ease-in" },
    { offset: .61, transform: "translateY(-2%) scale(.96,1.02)" },
    { offset: .67, transform: "scale(1.15,.79)", easing: "ease-out" },
    { offset: .8, transform: `translateY(-12%) rotate(${-sign*5}deg)`, easing: "ease-in" },
    { offset: .92, transform: "scale(1.05,.94)" },
    { offset: 1, transform: "none" },
  ], duration);
  shadow.animate([
    { transform: "scaleX(1)" },
    { offset: .41, transform: "scaleX(.48)", opacity: .3 },
    { offset: .67, transform: "scaleX(1.12)" },
    { offset: .8, transform: "scaleX(.78)" },
    { transform: "scaleX(1)" },
  ], duration);
  eyes.animate([
    { transform: "none" },
    { offset: .13, transform: "scaleY(.16)" },
    { offset: .25, transform: "translateY(-5px) scaleY(1.12)" },
    { offset: .58, transform: "translateY(-2px)" },
    { offset: .67, transform: "scaleY(.22)" },
    { offset: .79, transform: "none" },
    { transform: "none" },
  ], duration);
}

function look(event: PointerEvent<HTMLSpanElement>) {
  const node = event.currentTarget;
  const rect = node.getBoundingClientRect();
  const x = (event.clientX - rect.left) / rect.width - .5;
  const y = (event.clientY - rect.top) / rect.height - .5;
  node.style.setProperty("--look-x", (x * 23).toFixed(2) + "px");
  node.style.setProperty("--look-y", (y * 16).toFixed(2) + "px");
}

export function BankFace({ index }: { index: number }) {
  const id = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const variant = index % faces.length;
  const [top, middle, base, shape] = faces[variant];
  return <span className="bank-face" aria-hidden="true"
    data-side={variant % 2 ? 1 : -1}
    style={{ "--blink-delay": `${-variant * .71}s` } as CSSProperties}
    onPointerEnter={event => {
      look(event);
      if (event.pointerType !== "touch") hop(event.currentTarget);
    }}
    onPointerMove={look}
    onPointerDown={event => { look(event); hop(event.currentTarget); }}
    onPointerLeave={event => {
      event.currentTarget.style.removeProperty("--look-x");
      event.currentTarget.style.removeProperty("--look-y");
    }}>
    <span className="face-shadow"/>
    <svg viewBox="0 0 100 100">
      <defs>
        <radialGradient id={id} cx=".38" cy=".27" r=".76">
          <stop stopColor={top}/><stop offset=".58" stopColor={middle}/><stop offset="1" stopColor={base}/>
        </radialGradient>
      </defs>
      <path d={shape} fill={`url(#${id})`} stroke={base} strokeOpacity=".25"/>
      <g className="face-gaze">
        <g className="face-expression">
          <g className="face-eyes" fill="#19203f">
            <ellipse cx="38" cy="50" rx="5.6" ry="8.2"/>
            <ellipse cx="62" cy="50" rx="5.6" ry="8.2"/>
          </g>
        </g>
      </g>
    </svg>
  </span>;
}
