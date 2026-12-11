'use client';

import { AreaGate } from '../../../components/AreaShell';
import { FormsScreen } from '../../../components/forms/FormsScreen';

/** Moduli del sito: tipo di avviso privacy di ciascuno (DR-468). */
export default function ModuliPage(): React.JSX.Element {
  return (
    <AreaGate area="impostazioni">
      <FormsScreen />
    </AreaGate>
  );
}
