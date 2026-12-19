import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { motion, useReducedMotion } from "motion/react";

// Adapted from Magic UI Blur Fade (MIT).
export function BlurFade({
  children,
  delay = 0,
}: {
  children: ReactNode;
  delay?: number;
}) {
  const reduced = useReducedMotion();
  return (
    <motion.div
      initial={reduced ? false : { opacity: 0, y: 8, filter: "blur(5px)" }}
      animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
      transition={{
        duration: reduced ? 0 : 0.43,
        delay: reduced ? 0 : delay,
        ease: [0.23, 1, 0.32, 1],
      }}
    >
      {children}
    </motion.div>
  );
}

// Liquid Glass JS's rounded-rectangle distance field (MIT), sampled along the rim.
// An SVG displacement filter applies the field to the live backdrop.
function glassField(width: number, height: number, radius: number) {
  const canvas = document.createElement("canvas");
  canvas.width = Math.ceil(width / 3);
  canvas.height = Math.ceil(height / 3);
  const context = canvas.getContext("2d");
  if (!context || !canvas.width || !canvas.height) return "";
  const image = context.createImageData(canvas.width, canvas.height);
  for (let y = 0; y < canvas.height; y++) {
    for (let x = 0; x < canvas.width; x++) {
      const px = ((x + 0.5) * width) / canvas.width - width / 2;
      const py = ((y + 0.5) * height) / canvas.height - height / 2;
      const dx = Math.abs(px) - (width / 2 - radius);
      const dy = Math.abs(py) - (height / 2 - radius);
      const outside = Math.hypot(Math.max(dx, 0), Math.max(dy, 0));
      const distance = outside + Math.min(Math.max(dx, dy), 0) - radius;
      const edge = Math.max(0, 1 + distance / 13);
      const rim = edge * edge * 0.46;
      const length = outside || 1;
      const nx = outside
        ? (Math.max(dx, 0) / length) * Math.sign(px)
        : Number(dx > dy) * Math.sign(px);
      const ny = outside
        ? (Math.max(dy, 0) / length) * Math.sign(py)
        : Number(dy >= dx) * Math.sign(py);
      const index = (y * canvas.width + x) * 4;
      image.data[index] = 128 + 255 * rim * nx;
      image.data[index + 1] = 128 + 255 * rim * ny;
      image.data[index + 3] = 255;
    }
  }
  context.putImageData(image, 0, 0);
  return canvas.toDataURL();
}

export function LiquidGlass() {
  const surface = useRef<HTMLDivElement>(null);
  const [field, setField] = useState("");
  const id = useId();
  useEffect(() => {
    const element = surface.current;
    if (!element || !CSS.supports("backdrop-filter", 'url("#glass")')) return;
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      const corner = Number.parseFloat(
        getComputedStyle(element).borderTopLeftRadius,
      );
      if (width > 44 && height > 44) {
        setField(glassField(width, height, Math.min(corner || 22, height / 2)));
      }
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  return (
    <>
      {field && (
        <svg width="0" height="0" className="glass-filter" aria-hidden="true">
          <defs>
            <filter
              id={id}
              x="0%"
              y="0%"
              width="100%"
              height="100%"
              colorInterpolationFilters="sRGB"
            >
              <feImage
                href={field}
                preserveAspectRatio="none"
                result="displacement"
              />
              <feDisplacementMap
                in="SourceGraphic"
                in2="displacement"
                scale="20"
                xChannelSelector="R"
                yChannelSelector="G"
              />
            </filter>
          </defs>
        </svg>
      )}
      <div
        ref={surface}
        aria-hidden="true"
        className="navbar-glass"
        style={
          field
            ? { backdropFilter: `blur(8px) saturate(155%) url("#${id}")` }
            : undefined
        }
      />
    </>
  );
}
