import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { DomainError } from '../domain';
/** Adapter boundary for a future approved marketplace provider. Simulator only. */
export type GatewayRequest = {
  bookingId: string;
  amount: number;
  idempotencyKey: string;
  outcome: 'success' | 'failed' | 'cancelled';
};
export type GatewayEvent = {
  bookingId: string;
  amount: number;
  idempotencyKey: string;
  status: 'succeeded' | 'failed' | 'cancelled';
  simulated: true;
};
const localKey = randomBytes(32);
export class SimulatedGateway {
  constructor(private readonly key: Buffer = localKey) {}
  checkout(request: GatewayRequest) {
    const event: GatewayEvent = {
      bookingId: request.bookingId,
      amount: request.amount,
      idempotencyKey: request.idempotencyKey,
      status: request.outcome === 'success' ? 'succeeded' : request.outcome,
      simulated: true,
    };
    const body = JSON.stringify(event);
    return { body, signature: createHmac('sha256', this.key).update(body).digest('hex') };
  }
  verify(body: string, signature: string, expected: Omit<GatewayRequest, 'outcome'>): GatewayEvent {
    const calculated = createHmac('sha256', this.key).update(body).digest();
    const actual = Buffer.from(signature, 'hex');
    if (actual.length !== calculated.length || !timingSafeEqual(actual, calculated))
      throw new DomainError('Invalid simulated gateway signature', 403);
    const event = JSON.parse(body) as GatewayEvent;
    if (
      event.bookingId !== expected.bookingId ||
      event.amount !== expected.amount ||
      event.idempotencyKey !== expected.idempotencyKey ||
      event.simulated !== true
    )
      throw new DomainError('Simulated gateway event does not match the payment', 403);
    return event;
  }
}
