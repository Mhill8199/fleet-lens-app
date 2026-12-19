import {
  getTriageStep,
  lookupFault,
  type DemoFault,
} from '@/data/demoFaults';
import type { DiagnosticJob, HudCardState, LogEntry } from '@/services/localJobs';

export const END_DIAGNOSIS_PHRASES = [
  'diagnosis complete',
  'diag complete',
  'end diagnosis',
  'stop diagnosis',
  'done diagnosing',
  'finished diagnosing',
  'found it',
  'root cause found',
  'issue found',
] as const;

export function isEndDiagnosisPhrase(text: string): boolean {
  const normalized = text.trim().toLowerCase().replace(/[^\w\s]/g, ' ').replace(/\s+/g, ' ');
  return END_DIAGNOSIS_PHRASES.some(
    (phrase) => normalized === phrase || normalized.includes(phrase),
  );
}

export function parseReadingValue(text: string): number | null {
  const match = text
    .toLowerCase()
    .replace(/,/g, '')
    .match(/(-?\d+(?:\.\d+)?)\s*(?:v|volts?|psi|ppm|f|%|inhg)?/);
  if (!match?.[1]) return null;
  const value = Number(match[1]);
  return Number.isFinite(value) ? value : null;
}

export function parseSpecRange(
  spec: string,
): { min: number; max: number } | null {
  const match = spec.match(
    /(-?\d+(?:\.\d+)?)\s*(?:v|volts?)?\s*[-–to]+\s*(-?\d+(?:\.\d+)?)/i,
  );
  if (!match?.[1] || !match[2]) return null;
  const min = Number(match[1]);
  const max = Number(match[2]);
  if (!Number.isFinite(min) || !Number.isFinite(max)) return null;
  return { min: Math.min(min, max), max: Math.max(min, max) };
}

export function evaluateReading(
  reading: number,
  spec: string,
): 'in_spec' | 'out_of_spec' | 'unknown' {
  const range = parseSpecRange(spec);
  if (!range) return 'unknown';
  return reading >= range.min && reading <= range.max ? 'in_spec' : 'out_of_spec';
}

export type DiagnosisAdvance = {
  logs: LogEntry[];
  hudState: HudCardState;
  diagnosticStepIndex: number;
  diagnosisComplete: boolean;
  suggestedRepairTitle?: string;
};

function nextLog(speaker: LogEntry['speaker'], text: string, offset = 0): LogEntry {
  return {
    id: `${Date.now() + offset}`,
    speaker,
    text,
  };
}

export function completeDiagnosis(job: DiagnosticJob, techText: string): DiagnosisAdvance {
  const fault = lookupFault(job.faultCode);
  const summary = fault
    ? `Diagnosis complete for ${fault.code} ${fault.title}. Root cause captured. Create a repair line item or switch the timer from Diagnostics to Repair.`
    : 'Diagnosis complete. Create a repair line item or switch the timer from Diagnostics to Repair.';

  return {
    logs: [...job.logs, nextLog('tech', techText), nextLog('ai', summary, 1)],
    hudState: {
      step: 'Diagnosis complete',
      spec: fault?.title || 'Root cause recorded',
      next: 'Create Repair Line Item',
    },
    diagnosticStepIndex: job.diagnosticStepIndex ?? 0,
    diagnosisComplete: true,
    suggestedRepairTitle: fault ? `Repair: ${fault.title}` : 'Repair line item',
  };
}

function applyFaultStep(fault: DemoFault, stepIndex: number): HudCardState {
  const step = getTriageStep(fault, stepIndex) ?? fault.triageSteps[fault.triageSteps.length - 1];
  return { ...step.hud_card };
}

export function advanceDiagnosis(
  job: DiagnosticJob,
  techText: string,
): DiagnosisAdvance {
  if (job.diagnosisComplete) {
    return {
      logs: [
        ...job.logs,
        nextLog('tech', techText),
        nextLog('ai', 'Diagnosis is already complete. Create a repair line item when ready.', 1),
      ],
      hudState: job.hudState,
      diagnosticStepIndex: job.diagnosticStepIndex ?? 0,
      diagnosisComplete: true,
      suggestedRepairTitle: job.suggestedRepairTitle,
    };
  }

  if (isEndDiagnosisPhrase(techText)) {
    return completeDiagnosis(job, techText);
  }

  const fault = lookupFault(job.faultCode);
  const currentIndex = job.diagnosticStepIndex ?? 0;
  const reading = parseReadingValue(techText);

  if (fault && reading !== null) {
    const current = getTriageStep(fault, currentIndex) ?? fault.triageSteps[0];
    const verdict = evaluateReading(reading, current.hud_card.spec || job.hudState.spec);
    const verdictText =
      verdict === 'in_spec'
        ? `${reading} is within spec (${current.hud_card.spec}).`
        : verdict === 'out_of_spec'
          ? `${reading} is outside spec (${current.hud_card.spec}).`
          : `Recorded reading ${reading}.`;

    const nextIndex = currentIndex + 1;
    if (nextIndex >= fault.triageSteps.length) {
      const done = completeDiagnosis(job, techText);
      return {
        ...done,
        logs: [
          ...job.logs,
          nextLog('tech', techText),
          nextLog('ai', `${verdictText} Final diagnostic step complete.`, 1),
        ],
      };
    }

    const nextStep = fault.triageSteps[nextIndex];
    return {
      logs: [
        ...job.logs,
        nextLog('tech', techText),
        nextLog('ai', `${verdictText} ${nextStep.voice_response}`, 1),
      ],
      hudState: applyFaultStep(fault, nextIndex),
      diagnosticStepIndex: nextIndex,
      diagnosisComplete: false,
    };
  }

  if (fault) {
    const nextIndex = Math.min(currentIndex + 1, fault.triageSteps.length - 1);
    if (currentIndex >= fault.triageSteps.length - 1) {
      return completeDiagnosis(job, techText);
    }
    const nextStep = fault.triageSteps[nextIndex];
    return {
      logs: [
        ...job.logs,
        nextLog('tech', techText),
        nextLog('ai', nextStep.voice_response, 1),
      ],
      hudState: applyFaultStep(fault, nextIndex),
      diagnosticStepIndex: nextIndex,
      diagnosisComplete: false,
    };
  }

  return {
    logs: [
      ...job.logs,
      nextLog('tech', techText),
      nextLog(
        'ai',
        'Logged. Continue the current test, or say End Diagnosis when the root cause is found.',
        1,
      ),
    ],
    hudState: job.hudState,
    diagnosticStepIndex: currentIndex,
    diagnosisComplete: false,
  };
}
