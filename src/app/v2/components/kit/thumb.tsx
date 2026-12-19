import Image from "next/image";
import { Package } from "lucide-react";

/** Rounded square image-or-placeholder — one look for every item/material
 *  picture in the app (picker tiles, cart rows, ingredient lists). */
export function Thumb({ imageUrl, alt, size = 40 }: { imageUrl?: string; alt: string; size?: number }) {
  return (
    <span className="v2-thumb" style={{ width: size, height: size }}>
      {imageUrl ? (
        <Image src={imageUrl} alt={alt} width={size} height={size} unoptimized />
      ) : (
        <Package style={{ width: size * 0.5, height: size * 0.5 }} aria-hidden="true" />
      )}
    </span>
  );
}
