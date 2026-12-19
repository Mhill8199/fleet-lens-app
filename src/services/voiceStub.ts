export const VOICE_COMMANDS = [
  'Clear',
  'Blocked',
  'Next step',
  'Repeat',
  'Log photo',
] as const;

export type VoiceCommand = (typeof VOICE_COMMANDS)[number];

export type VoiceCommandEvent = {
  command: VoiceCommand;
  transcript: string;
  recognizedAt: string;
};

export type VoiceCommandListener = (event: VoiceCommandEvent) => void;

export type Unsubscribe = () => void;

export interface VoiceCommandService {
  startListening(): Promise<void>;
  stopListening(): Promise<void>;
  isListening(): boolean;
  subscribe(listener: VoiceCommandListener): Unsubscribe;
  parseTranscript(transcript: string): VoiceCommand | null;
}

const COMMAND_ALIASES: Record<VoiceCommand, readonly string[]> = {
  Clear: ['clear', 'tubes clear', 'its clear', "it's clear"],
  Blocked: ['blocked', 'restricted', 'clogged', 'tubes blocked'],
  'Next step': ['next step', 'next', 'continue', 'go next'],
  Repeat: ['repeat', 'say again', 'repeat that'],
  'Log photo': ['log photo', 'take photo', 'photo', 'capture photo'],
};

export function normalizeTranscript(transcript: string): string {
  return transcript
    .trim()
    .toLowerCase()
    .replace(/[^\w\s']/g, ' ')
    .replace(/\s+/g, ' ');
}

export function parseVoiceCommand(transcript: string): VoiceCommand | null {
  const normalized = normalizeTranscript(transcript);
  if (!normalized) return null;

  for (const command of VOICE_COMMANDS) {
    const aliases = COMMAND_ALIASES[command];
    if (aliases.some((alias) => normalized === alias || normalized.includes(alias))) {
      return command;
    }
  }

  return null;
}

export function isVoiceCommand(value: string): value is VoiceCommand {
  return (VOICE_COMMANDS as readonly string[]).includes(value);
}

type ListenerSet = Set<VoiceCommandListener>;

abstract class BaseVoiceCommandService implements VoiceCommandService {
  protected listening = false;
  private readonly listeners: ListenerSet = new Set();

  abstract startListening(): Promise<void>;
  abstract stopListening(): Promise<void>;

  isListening(): boolean {
    return this.listening;
  }

  subscribe(listener: VoiceCommandListener): Unsubscribe {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  parseTranscript(transcript: string): VoiceCommand | null {
    return parseVoiceCommand(transcript);
  }

  protected emit(command: VoiceCommand, transcript: string): void {
    const event: VoiceCommandEvent = {
      command,
      transcript,
      recognizedAt: new Date().toISOString(),
    };
    for (const listener of this.listeners) {
      listener(event);
    }
  }
}

export class MockVoiceCommandService extends BaseVoiceCommandService {
  async startListening(): Promise<void> {
    this.listening = true;
  }

  async stopListening(): Promise<void> {
    this.listening = false;
  }

  simulateCommand(command: VoiceCommand, transcript: string = command): void {
    if (!this.listening) return;
    this.emit(command, transcript);
  }

  simulateTranscript(transcript: string): VoiceCommand | null {
    if (!this.listening) return null;
    const command = this.parseTranscript(transcript);
    if (!command) return null;
    this.emit(command, transcript);
    return command;
  }
}

export function createMockVoiceCommandService(): MockVoiceCommandService {
  return new MockVoiceCommandService();
}
