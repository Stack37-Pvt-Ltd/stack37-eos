import Image from 'next/image';
import Link from 'next/link';

export function Brand({ href = '/', compact = false }: { href?: string; compact?: boolean }) {
  return (
    <Link href={href} aria-label="Stackies" className="inline-flex shrink-0 py-1.5">
      <Image
        src="/stackies-logo.png"
        alt="Stackies"
        width={480}
        height={140}
        priority
        className={`w-auto object-contain ${compact ? 'h-8 max-w-[160px]' : 'h-12 sm:h-14'}`}
      />
    </Link>
  );
}
