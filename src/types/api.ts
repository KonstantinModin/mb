export interface ApiFailure {
  error: {
    code: string;
    message: string;
    field?: string;
  };
}
