export type HudCard = {
  step: string;
  spec: string;
  next: string;
};

export type TriageStep = {
  voice_response: string;
  hud_card: HudCard;
};

export type DemoFault = {
  code: string;
  spnFmi: string;
  title: string;
  engine: string;
  triageSteps: [TriageStep, TriageStep, TriageStep];
};

export const HUD_LINE_MAX = 36;

export const DEMO_FAULTS: readonly DemoFault[] = [
  {
    code: '1922',
    spnFmi: 'SPN 3251 FMI 0',
    title: 'DPF Soot Load High',
    engine: 'Cummins X15',
    triageSteps: [
      {
        voice_response:
          'Fault 1922 is high DPF soot load. Start by inspecting the differential pressure sensor tubes for soot, moisture, or a pinch.',
        hud_card: {
          step: 'Check DPF diff. sensor tubes',
          spec: '4.75-5.25V ref | 0.5-4.5V sig',
          next: 'Say "Clear" or "Blocked"',
        },
      },
      {
        voice_response:
          'With key on, engine off, measure sensor signal. A high reading with clean tubes points to a restricted DPF, not a wiring fault.',
        hud_card: {
          step: 'Measure DPF dP sensor V',
          spec: 'KOEO signal 0.5-1.0V idle',
          next: 'Report voltage reading',
        },
      },
      {
        voice_response:
          'If tubes and voltage look good, check soot load and last regen. A parked regen may clear the code if the DPF is not ash-loaded.',
        hud_card: {
          step: 'Check soot % and last regen',
          spec: 'Soot under 80% after regen',
          next: 'Say "Next step" to log',
        },
      },
    ],
  },
  {
    code: '2772',
    spnFmi: 'SPN 3226 FMI 2',
    title: 'SCR Outlet NOx Erratic',
    engine: 'Cummins X15',
    triageSteps: [
      {
        voice_response:
          'Fault 2772 is an erratic SCR outlet NOx sensor. Inspect the sensor harness and connector for DEF splash, heat damage, or a loose lock.',
        hud_card: {
          step: 'Inspect outlet NOx connector',
          spec: 'Lock seated, no DEF crust',
          next: 'Say "Clear" or "Blocked"',
        },
      },
      {
        voice_response:
          'Compare inlet and outlet NOx after a warm idle. Outlet should drop once the SCR is above light-off temperature.',
        hud_card: {
          step: 'Compare in/out NOx ppm',
          spec: 'SCR >250C, outlet falls',
          next: 'Report NOx readings',
        },
      },
      {
        voice_response:
          'If NOx stays high, check DEF quality and dosing. Contaminated DEF or a stuck doser can look like a bad outlet sensor.',
        hud_card: {
          step: 'Check DEF quality and dose',
          spec: 'DEF 32.5% urea, no crystals',
          next: 'Say "Next step" to log',
        },
      },
    ],
  },
  {
    code: '151',
    spnFmi: 'SPN 110 FMI 0',
    title: 'Engine Coolant Temp High',
    engine: 'CAT C15',
    triageSteps: [
      {
        voice_response:
          'SPN 110 FMI 0 is high coolant temperature. Confirm coolant level cold, then look for leaks at the radiator, hoses, and water pump weep hole.',
        hud_card: {
          step: 'Check coolant level cold',
          spec: 'Full in sight glass, no leak',
          next: 'Say "Clear" or "Blocked"',
        },
      },
      {
        voice_response:
          'With the engine at operating temp, confirm the fan clutch is engaged and the radiator core is not packed with debris.',
        hud_card: {
          step: 'Check fan clutch and core',
          spec: 'Fan locks, fins clear',
          next: 'Report fan lock state',
        },
      },
      {
        voice_response:
          'If cooling airflow is good, compare dash temp to a scan-tool reading. A stuck thermostat or failed sensor can split those numbers.',
        hud_card: {
          step: 'Compare dash vs scan temp',
          spec: 'Match within 5F at 190F',
          next: 'Say "Next step" to log',
        },
      },
    ],
  },
  {
    code: '2387',
    spnFmi: 'SPN 641 FMI 7',
    title: 'VGT Actuator Not Responding',
    engine: 'Cummins X15',
    triageSteps: [
      {
        voice_response:
          'Fault 2387 is VGT actuator not responding. Inspect the actuator connector and linkage for oil, corrosion, or a seized vane command.',
        hud_card: {
          step: 'Inspect VGT actuator plug',
          spec: 'Pins clean, lock clicked',
          next: 'Say "Clear" or "Blocked"',
        },
      },
      {
        voice_response:
          'Key on, command a VGT sweep if the tool allows. Listen for actuator travel and watch boost command versus actual.',
        hud_card: {
          step: 'Command VGT sweep KOEO',
          spec: 'Actuator moves full stroke',
          next: 'Report sweep result',
        },
      },
      {
        voice_response:
          'If the actuator moves but boost stays low, check charge-air pipes and the CAC for splits. A boost leak can set a related VGT code.',
        hud_card: {
          step: 'Check CAC pipes for leaks',
          spec: 'No oil mist at boots',
          next: 'Say "Next step" to log',
        },
      },
    ],
  },
  {
    code: '559',
    spnFmi: 'SPN 157 FMI 18',
    title: 'Fuel Rail Pressure Low',
    engine: 'Cummins X15',
    triageSteps: [
      {
        voice_response:
          'Fault 559 is low injector metering rail pressure. Start with fuel supply: tank level, primary filter restriction, and air in the sight glass.',
        hud_card: {
          step: 'Check fuel supply and filter',
          spec: 'No air in sight glass',
          next: 'Say "Clear" or "Blocked"',
        },
      },
      {
        voice_response:
          'Measure inlet restriction at the gear pump. High restriction starves the high-pressure pump and drops rail pressure under load.',
        hud_card: {
          step: 'Measure gear-pump inlet',
          spec: 'Inlet vac under 6 inHg',
          next: 'Report restriction value',
        },
      },
      {
        voice_response:
          'If supply is good, compare commanded versus actual rail pressure at idle and snap throttle. A stuck IMV or leaking injector can hold pressure low.',
        hud_card: {
          step: 'Compare cmd vs act rail psi',
          spec: 'Idle act within 500 psi',
          next: 'Say "Next step" to log',
        },
      },
    ],
  },
];

const SPN_FMI_PATTERN = /(?:SPN\s*)?(\d+)\s*(?:\/|,|\s)+\s*(?:FMI\s*)?(\d+)/i;

export function normalizeFaultQuery(query: string): string {
  return query.trim().toUpperCase().replace(/\s+/g, ' ');
}

export function parseSpnFmi(query: string): { spn: number; fmi: number } | null {
  const match = query.match(SPN_FMI_PATTERN);
  if (!match) return null;
  return { spn: Number(match[1]), fmi: Number(match[2]) };
}

export function lookupFaultByCode(code: string): DemoFault | undefined {
  const needle = normalizeFaultQuery(code);
  return DEMO_FAULTS.find((fault) => normalizeFaultQuery(fault.code) === needle);
}

export function lookupFaultBySpnFmi(
  spn: number,
  fmi: number,
): DemoFault | undefined {
  return DEMO_FAULTS.find((fault) => {
    const parsed = parseSpnFmi(fault.spnFmi);
    return parsed?.spn === spn && parsed.fmi === fmi;
  });
}

export function lookupFault(query: string): DemoFault | undefined {
  const trimmed = query.trim();
  if (!trimmed) return undefined;

  const byCode = lookupFaultByCode(trimmed);
  if (byCode) return byCode;

  const parsed = parseSpnFmi(trimmed);
  if (parsed) {
    const bySpn = lookupFaultBySpnFmi(parsed.spn, parsed.fmi);
    if (bySpn) return bySpn;
  }

  const needle = normalizeFaultQuery(trimmed);
  return DEMO_FAULTS.find((fault) => {
    const haystack = normalizeFaultQuery(
      `${fault.code} ${fault.spnFmi} ${fault.title} ${fault.engine}`,
    );
    return haystack.includes(needle);
  });
}

export function getTriageStep(
  fault: DemoFault,
  stepIndex: number,
): TriageStep | undefined {
  return fault.triageSteps[stepIndex];
}
