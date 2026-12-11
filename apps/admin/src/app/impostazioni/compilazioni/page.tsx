'use client';

import { AreaGate } from '../../../components/AreaShell';
import { SubmissionsScreen } from '../../../components/submissions/SubmissionsScreen';

/** Compilazioni dei moduli: sola lettura, con il permesso `submissions.read`. */
export default function CompilazioniPage(): React.JSX.Element {
  return (
    <AreaGate area="impostazioni">
      <SubmissionsScreen />
    </AreaGate>
  );
}
