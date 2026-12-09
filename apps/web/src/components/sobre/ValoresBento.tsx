import MagicBento, { type MagicBentoItem } from "../ui/MagicBento";

export interface Valor {
  icono: string;
  titulo: string;
  descripcion: string;
}

interface Props {
  valores: Valor[];
  fotos: string[];
}

const TAMANOS = [
  { colSpan: 2, rowSpan: 2 },
  { colSpan: 2, rowSpan: 1 },
  { colSpan: 1, rowSpan: 1 },
  { colSpan: 1, rowSpan: 1 },
  { colSpan: 2, rowSpan: 1 },
  { colSpan: 2, rowSpan: 1 },
];

export default function ValoresBento({ valores, fotos }: Props) {
  const items: MagicBentoItem[] = valores.map((v, i) => {
    const grande = i === 0;
    const foto = i === 0 ? fotos[0] : i === 4 ? fotos[1] : undefined;
    return {
      id: v.titulo,
      ...(TAMANOS[i] ?? { colSpan: 1, rowSpan: 1 }),
      image: foto,
      content: (
        <div className="flex h-full flex-col justify-between gap-4">
          <span className="grid size-12 shrink-0 place-items-center rounded-full bg-dorado-400/15 text-2xl text-dorado-400">
            <i className={`ti ${v.icono}`} aria-hidden="true" />
          </span>
          <div>
            <h3 className={`font-display text-white ${grande ? "text-4xl" : "text-2xl"}`}>{v.titulo}</h3>
            <p className={`mt-2 leading-relaxed text-white/75 ${grande ? "max-w-md text-lg" : "text-[15px]"}`}>
              {v.descripcion}
            </p>
          </div>
        </div>
      ),
    };
  });

  return (
    <MagicBento
      items={items}
      columns={4}
      rowHeight={250}
      gap={16}
      radius={20}
      theme="dark"
      glowColor="#d4b25f"
      spotlightRadius={320}
      textAutoHide={false}
      enableStars={false}
      enableTilt={false}
      enableMagnetism={false}
      clickEffect
      style={{
        "--mb-surface": "linear-gradient(180deg, var(--color-marino-800) 0%, var(--color-marino-900) 100%)",
        "--mb-pad": "28px",
      } as React.CSSProperties}
    />
  );
}