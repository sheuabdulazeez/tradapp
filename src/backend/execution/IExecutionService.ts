import { Exchange, TradeDirection } from "../smc/types";

export interface OrderPreview {
  exchange: Exchange;
  symbol: string;
  direction: Exclude<TradeDirection, "NO_TRADE">;
  entryPrice: number;
  stopLoss: number;
  takeProfits: number[];
  quantity: number;
  estimatedRisk: number;
}

export interface ExecutionResult {
  accepted: boolean;
  orderId?: string;
  message: string;
}

export interface IExecutionService {
  previewOrder(order: OrderPreview): Promise<OrderPreview>;
  executeOrder(order: OrderPreview): Promise<ExecutionResult>;
}
