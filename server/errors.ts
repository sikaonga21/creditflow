/** A form the visitor can fix: field name → message. */
export class ValidationError extends Error {
  readonly fields: Record<string, string>;
  constructor(fields: Record<string, string>, message = 'Please check the highlighted fields.') {
    super(message);
    this.fields = fields;
  }
}

/** The upload went over the size limit. */
export class TooLargeError extends Error {}
