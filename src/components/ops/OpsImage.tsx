import Image from "next/image";
import { bundledImageProps } from "@/lib/bundled-images";

type OpsImageProps = {
  src: string;
  alt: string;
  sizes: string;
  className?: string;
  fetchPriority?: "high" | "low" | "auto";
} & ({ fill: true; width?: never; height?: never } |
     { fill?: false; width: number; height: number });

/** Serve bundled photos directly, keeping Next's existing loader for other media. */
export function OpsImage({ src, fill, width, height, ...props }: OpsImageProps) {
  const image = bundledImageProps(src, !fill);
  if (!image.srcSet) {
    return <Image src={src} fill={fill} width={width} height={height} {...props} />;
  }

  return (
    <img
      {...props}
      {...image}
      width={width}
      height={height}
      loading="lazy"
      decoding="async"
      style={fill ? { position: "absolute", inset: 0, width: "100%", height: "100%" } : undefined}
    />
  );
}
