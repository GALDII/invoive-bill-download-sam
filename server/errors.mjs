/** An error whose message is safe to show; fields holds { fieldKey: message } for the form. */
export class HttpError extends Error {
  constructor(status, message, fields) {
    super(message);
    this.status = status;
    this.fields = fields;
  }
}
