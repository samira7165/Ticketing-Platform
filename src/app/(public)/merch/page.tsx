import { MERCH } from '@/lib/event';
import { MerchGrid } from './MerchGrid';

export const metadata = { title: 'Digital merch — Cholo Bangladesh' };

export default function MerchPage() {
  return (
    <div className="stage">
      <MerchGrid items={MERCH}>
        <p className="label">Merch table — Free with your pass</p>
        <h1 className="display merch-h1">Take a piece of the night home.</h1>
        <p className="merch-intro">
          Unlock items with your verified GP pass. Some are free right away, some unlock after you check in at the gate, and some you earn with points from the daily lyrics game.
        </p>
      </MerchGrid>
    </div>
  );
}
