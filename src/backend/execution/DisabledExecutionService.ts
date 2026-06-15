import {
  ExecutionResult,
  IExecutionService,
  OrderPreview
} from "./IExecutionService";

export class DisabledExecutionService implements IExecutionService {
  async previewOrder(order: OrderPreview): Promise<OrderPreview> {
    return order;
  }

  async executeOrder(): Promise<ExecutionResult> {
    return {
      accepted: false,
      message: "Live execution is disabled until a later validated phase."
    };
  }
}
