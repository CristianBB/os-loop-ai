export class PolicyDeniedError extends Error {
  constructor(
    public readonly reasonCode: string,
    message: string,
  ) {
    super(message);
    this.name = 'PolicyDeniedError';
  }
}

export class PolicyApprovalRequiredError extends Error {
  constructor(
    public readonly reasonCode: string,
    message: string,
  ) {
    super(message);
    this.name = 'PolicyApprovalRequiredError';
  }
}
