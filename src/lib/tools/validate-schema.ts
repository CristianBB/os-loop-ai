export interface SchemaValidationError {
  path: string;
  message: string;
  expected?: string;
  received?: string;
}

export interface SchemaValidationResult {
  valid: boolean;
  errors: SchemaValidationError[];
}

type SchemaNode = Record<string, unknown>;

function getType(value: unknown): string {
  if (value === null) return 'null';
  if (Array.isArray(value)) return 'array';
  return typeof value;
}

function validateNode(data: unknown, schema: SchemaNode, path: string, errors: SchemaValidationError[]): void {
  const expectedType = schema.type as string | undefined;

  if (expectedType) {
    const actualType = getType(data);
    if (actualType !== expectedType) {
      errors.push({
        path: path || '(root)',
        message: `Expected type "${expectedType}" but received "${actualType}"`,
        expected: expectedType,
        received: actualType,
      });
      return;
    }
  }

  if (expectedType === 'object' && typeof data === 'object' && data !== null && !Array.isArray(data)) {
    validateObject(data as Record<string, unknown>, schema, path, errors);
  } else if (expectedType === 'string' && typeof data === 'string') {
    validateString(data, schema, path, errors);
  } else if (expectedType === 'number' && typeof data === 'number') {
    validateNumber(data, schema, path, errors);
  } else if (expectedType === 'array' && Array.isArray(data)) {
    validateArray(data, schema, path, errors);
  }
}

function validateObject(
  data: Record<string, unknown>,
  schema: SchemaNode,
  path: string,
  errors: SchemaValidationError[],
): void {
  const properties = schema.properties as Record<string, SchemaNode> | undefined;
  const required = schema.required as string[] | undefined;
  const additionalProperties = schema.additionalProperties;

  if (required) {
    for (const key of required) {
      if (!(key in data)) {
        errors.push({
          path: path ? `${path}.${key}` : key,
          message: `Property "${key}" is required`,
        });
      }
    }
  }

  if (properties) {
    for (const [key, propSchema] of Object.entries(properties)) {
      if (key in data) {
        const childPath = path ? `${path}.${key}` : key;
        validateNode(data[key], propSchema, childPath, errors);
      }
    }
  }

  if (additionalProperties === false && properties) {
    const allowedKeys = new Set(Object.keys(properties));
    for (const key of Object.keys(data)) {
      if (!allowedKeys.has(key)) {
        errors.push({
          path: path ? `${path}.${key}` : key,
          message: `Additional property "${key}" is not allowed`,
        });
      }
    }
  }
}

function validateString(data: string, schema: SchemaNode, path: string, errors: SchemaValidationError[]): void {
  const enumValues = schema.enum as string[] | undefined;
  if (enumValues && !enumValues.includes(data)) {
    errors.push({
      path,
      message: `Value "${data}" is not one of the allowed values: ${enumValues.join(', ')}`,
      expected: enumValues.join(' | '),
      received: data,
    });
  }

  const minLength = schema.minLength as number | undefined;
  if (minLength !== undefined && data.length < minLength) {
    errors.push({
      path,
      message: `String length ${data.length} is less than minimum ${minLength}`,
    });
  }

  const maxLength = schema.maxLength as number | undefined;
  if (maxLength !== undefined && data.length > maxLength) {
    errors.push({
      path,
      message: `String length ${data.length} exceeds maximum ${maxLength}`,
    });
  }

  const pattern = schema.pattern as string | undefined;
  if (pattern) {
    const regex = new RegExp(pattern);
    if (!regex.test(data)) {
      errors.push({
        path,
        message: `String does not match pattern "${pattern}"`,
      });
    }
  }
}

function validateNumber(data: number, schema: SchemaNode, path: string, errors: SchemaValidationError[]): void {
  const minimum = schema.minimum as number | undefined;
  if (minimum !== undefined && data < minimum) {
    errors.push({
      path,
      message: `Value ${data} is less than minimum ${minimum}`,
    });
  }

  const maximum = schema.maximum as number | undefined;
  if (maximum !== undefined && data > maximum) {
    errors.push({
      path,
      message: `Value ${data} exceeds maximum ${maximum}`,
    });
  }
}

function validateArray(data: unknown[], schema: SchemaNode, path: string, errors: SchemaValidationError[]): void {
  const items = schema.items as SchemaNode | undefined;
  if (items) {
    for (let i = 0; i < data.length; i++) {
      validateNode(data[i], items, `${path}[${i}]`, errors);
    }
  }
}

export function validateAgainstSchema(
  data: unknown,
  schema: Record<string, unknown>,
): SchemaValidationResult {
  const errors: SchemaValidationError[] = [];
  validateNode(data, schema, '', errors);
  return { valid: errors.length === 0, errors };
}
