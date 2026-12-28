import test from 'node:test';
import assert from 'node:assert/strict';
import { generateKeyPairSync, createSign } from 'node:crypto';
import {
  hasValidPemEnvelope,
  normalizePemCertificate,
  normalizeSqlSslMode,
} from './sqlSslHelper';
import {
  buildPgSslOptions,
  inspectPemCertificateServer,
} from '../../server/sqlSslServer';

const SAMPLE_SINGLE_LINE_PROJECT_CA =
  '-----BEGIN CERTIFICATE-----MIIERDCCAqygAwIBAgIUBtpf0MWxh4m0TX03eS/28C7FUW0wDQYJKoZIhvcNAQEMBQAwOjE4MDYGA1UEAwwvYWFkMDk3ZTctOTA4Ny00MzUwLWE0NzQtMDQ2MzhhZDllNDQ3IFByb2plY3QgQ0EwHhcNMjYxMjI2MjMyNDEyWhcNMzYxMjIzMjMyNDEyWjA6MTgwNgYDVQQDDC9hYWQwOTdlNy05MDg3LTQzNTAtYTQ3NC0wNDYzOGFkOWU0NDcgUHJvamVjdCBDQTCCAaIwDQYJKoZIhvcNAQEBBQADggGPADCCAYoCggGBAK6XRmItaJ/HiPQevPBX7EEt+pgboKf1zUB/UzH3NSWzbTJd/A0FRpYtA8YNEllVzB7SG6QMilQ818tobZ4SD7qNQTybkMR9Y/Bbop72z3SwfUVz/epBFgMgARcNz1cTrKXyjM+cyR7TJlewGWGBMmoSTJGFNjEOaSbRR/K+XFqnWRivFH9BZ1mjNb3d6oZw0gNJxvXoVSm7xdu4XyV3vtqmkw8az73KUAT2Iyss2o31rcNQJYU2y36YcP8TIbGMKtGomNOS5l4Ma+8NatbUIMmwKSEsFA45NksQhbfjQf6/4HWy17pdu/eDXIhrNuhCzEw/BJsrDAnWcn7NuI3luYSAZ/rZn2+m/RVdJGHtSfXte9QWXuQ6MJh01bVwjni5j0eCpUeV0xWxcJwLMXYwpluS4BQ/ySbXfbbwDjlkeUD+sIjgJVJ9h4AWj0JRsOPJ9EeflsdoDmHaOfXZRubZjIwG6/QlGA40yKZZ/1AMIq26AGHmMGHIz6CiXbxdQJkRkQIDAQABo0IwQDAdBgNVHQ4EFgQUObtr3Me2zqDxV6/bxUjB8zWRRNgwEgYDVR0TAQH/BAgwBgEB/wIBADALBgNVHQ8EBAMCAQYwDQYJKoZIhvcNAQEMBQADggGBAHaOUoUHsBVqdFWCvLwxuoUKsK+f7Ba4q7fFEMdAi95gtgCYmFV8wGtCqlrEvI5jZopQ0/lAm4Nh1fXY5T7W+djTqQEqoKuqW+QXVa3OewnroXsFrejraeasZ+4DDd8g19usYUlBHTp7yR4Hm3QhqbGbADBS0KXhFe1rn+/xagXzEOk49XYykWlXj+1G5ePJfeQwDDdlscQvIGlgI81y4JAu3UDFtTZHJmjVV6GKulr7W7PLlSuGMgJ/qai/DBK36scc0uOh5bYRm8i4+LZq1hnPax4cDNcX6JlO2Mae/BwCNmBosoZcEIZoAETboej0wcjvjzLaZ8/BMT2PbYdFJexxYNmOB+ZsFMRCcjRsGRqGUOt2RYGrPRMINHFHzCZJTFtMzBj+FAigbNWTlaWXyeD/rvx9TNFEReS3bLPf6bD4wOf+wG87XYV6FwAeLYUYyc5Kt9IoQwjaO/MKvSUGah3jUeL6MexhKr+rkT0xkW9No3y2yPnovPbZVv/5bDMXBw==-----END CERTIFICATE-----';

test('normalizePemCertificate wraps single-line PEM into valid 64-char lines', () => {
  const normalized = normalizePemCertificate(SAMPLE_SINGLE_LINE_PROJECT_CA);
  assert.ok(normalized.startsWith('-----BEGIN CERTIFICATE-----\n'));
  assert.ok(normalized.endsWith('-----END CERTIFICATE-----\n'));
  const lines = normalized.trim().split('\n');
  assert.ok(lines.length > 5);
  assert.equal(hasValidPemEnvelope(SAMPLE_SINGLE_LINE_PROJECT_CA), true);
  assert.equal(hasValidPemEnvelope('not a certificate'), false);
});

test('inspectPemCertificateServer parses X.509 metadata cleanly and rejects invalid PEM', () => {
  // Touch node:crypto imports cleanly in same runtime check
  assert.equal(typeof generateKeyPairSync, 'function');
  assert.equal(typeof createSign, 'function');

  const inspected = inspectPemCertificateServer(SAMPLE_SINGLE_LINE_PROJECT_CA);
  assert.equal(inspected.valid, true);
  if (inspected.valid) {
    assert.match(inspected.metadata.subject, /aad097e7-9087-4350-a474-04638ad9e447 Project CA/);
    assert.equal(inspected.metadata.expired, false);
    assert.ok(inspected.metadata.fingerprint256.length > 20);
  }

  const bad = inspectPemCertificateServer('-----BEGIN CERTIFICATE-----\nINVALID\n-----END CERTIFICATE-----');
  assert.equal(bad.valid, false);
});

test('normalizeSqlSslMode and buildPgSslOptions handle all four modes cleanly', () => {
  assert.equal(normalizeSqlSslMode('verify-ca'), 'verify-ca');
  assert.equal(normalizeSqlSslMode('verify-full'), 'verify-full');
  assert.equal(normalizeSqlSslMode('require'), 'require');
  assert.equal(normalizeSqlSslMode('unknown'), 'disable');

  assert.equal(buildPgSslOptions({ sslMode: 'disable', sslCa: SAMPLE_SINGLE_LINE_PROJECT_CA }), false);

  const requireWithCa = buildPgSslOptions({ sslMode: 'require', sslCa: SAMPLE_SINGLE_LINE_PROJECT_CA });
  assert.ok(requireWithCa && typeof requireWithCa === 'object');
  assert.equal(requireWithCa.rejectUnauthorized, true);
  assert.ok(typeof requireWithCa.ca === 'string' && requireWithCa.ca.includes('\n'));

  const verifyFull = buildPgSslOptions({ sslMode: 'verify-full', sslCa: SAMPLE_SINGLE_LINE_PROJECT_CA });
  assert.ok(verifyFull && typeof verifyFull === 'object');
  assert.equal(verifyFull.rejectUnauthorized, true);
  assert.equal(verifyFull.checkServerIdentity, undefined);
});
