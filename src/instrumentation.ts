import {
  registerOTel,
  OTLPHttpJsonTraceExporter,
} from '@vercel/otel';
import { ExportResultCode } from '@opentelemetry/core';
import type { SpanExporter } from '@opentelemetry/sdk-trace-base';
import { diag, DiagConsoleLogger, DiagLogLevel } from '@opentelemetry/api';

// Reduce noise in logs; set to DiagLogLevel.DEBUG when troubleshooting
diag.setLogger(new DiagConsoleLogger(), DiagLogLevel.ERROR);

/**
 * When `traceExporter` is omitted, @vercel/otel falls back to "auto" and may still
 * attach an OTLP HTTP exporter from OTEL_EXPORTER_OTLP_* env vars — which then
 * spams ECONNREFUSED in local dev if no collector is running.
 */
const noopTraceExporter: SpanExporter = {
  export(_spans, resultCallback) {
    resultCallback({ code: ExportResultCode.SUCCESS });
  },
  shutdown() {
    return Promise.resolve();
  },
};

function getOtelConfig() {
  const endpoint = process.env.OTEL_EXPORTER_OTLP_TRACES_ENDPOINT;
  // Only send traces when endpoint is set and we're in production (or explicitly enabled).
  // In development, the OTLP endpoint (e.g. 172.24.0.5) is often unreachable, causing
  // connect timeouts that can block the Edge runtime and break auth redirects.
  const tracesEnabled = Boolean(
    endpoint &&
      (process.env.NODE_ENV === 'production' || process.env.OTEL_TRACES_ENABLED === 'true'),
  );
  const serviceName =
    process.env.OTEL_SERVICE_NAME || process.env.npm_package_name || 'vanklass-landing';

  // Cardinality: resource attributes for filtering/grouping in SigNoz
  const attributes: Record<string, string> = {
    // Standard semantic conventions
    'service.version':
      process.env.SERVICE_VERSION || process.env.npm_package_version || '0.1.0',
    'deployment.environment.name':
      process.env.DEPLOYMENT_ENVIRONMENT || process.env.NODE_ENV || 'development',
    'service.namespace': process.env.SERVICE_NAMESPACE || 'vanklass',
    // Extra dimensions for self-hosted / multi-instance
    // process.arch is Node-only; use HOST_ARCH env or 'unknown' for Edge Runtime
    'host.arch': process.env.HOST_ARCH || 'unknown',
    'service.instance.id': process.env.SERVICE_INSTANCE_ID || '',
  };

  // Drop empty optional attributes so we don't send empty strings
  const filteredAttributes = Object.fromEntries(
    Object.entries(attributes).filter(([, v]) => v != null && v !== '')
  ) as Record<string, string>;

  return {
    serviceName,
    traceExporter: tracesEnabled
      ? new OTLPHttpJsonTraceExporter({
          url: endpoint!,
          // Self-hosted SigNoz: no ingestion key. For SigNoz Cloud, add:
          // headers: process.env.SIGNOZ_INGESTION_KEY
          //   ? { 'signoz-ingestion-key': process.env.SIGNOZ_INGESTION_KEY }
          //   : undefined,
        })
      : noopTraceExporter,
    attributes: filteredAttributes,
  };
}

// Satisfy Sentry's onRequestError check (server errors are handled by OTel)
export const onRequestError = () => {};

export function register() {
  const config = getOtelConfig();
  registerOTel(config);
}
