function parseInteger(
  name: string,
  rawValue: string | undefined,
  defaultValue: number,
  maximum: number,
): number {
  if (rawValue === undefined || rawValue.trim() === "") {
    return defaultValue;
  }

  const value = Number(rawValue);
  if (!Number.isInteger(value) || value < 1 || value > maximum) {
    throw new Error(`${name} must be an integer between 1 and ${maximum}`);
  }

  return value;
}

function requiredEnvironmentValue(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) {
    throw new Error(`${name} is required for MySQL access`);
  }

  return value;
}

export const appConfig = {
  port: parseInteger("PORT", process.env.PORT, 3000, 65_535),
};

export function getDatabaseConfig() {
  return {
    host: requiredEnvironmentValue("DATABASE_HOST"),
    port: parseInteger("DATABASE_PORT", process.env.DATABASE_PORT, 3306, 65_535),
    user: requiredEnvironmentValue("DATABASE_USER"),
    password: requiredEnvironmentValue("DATABASE_PASSWORD"),
    database: requiredEnvironmentValue("DATABASE_NAME"),
    connectionLimit: parseInteger(
      "DATABASE_CONNECTION_LIMIT",
      process.env.DATABASE_CONNECTION_LIMIT,
      10,
      100,
    ),
  };
}
