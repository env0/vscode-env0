/* eslint-disable @typescript-eslint/no-explicit-any */
import assert from "assert";
import https from "https";
import { delay, http, HttpResponse } from "msw";
import { setupServer } from "msw/node";
import { before, after, afterEach } from "mocha";
import { ENV0_API_URL } from "../../../common";
import { EnvironmentModel } from "../../../get-environments";
import {
  Credentials,
  DeploymentStatus,
  DeploymentStepLogsResponse,
  DeploymentStepResponse,
} from "../../../types";

const server = setupServer(
  http.all(`*`, () => {
    return new HttpResponse(null, { status: 200 });
  })
);

const assertAuth = (credentials: Credentials, authHeader: string | null) => {
  if (!authHeader) {
    throw new Error("no auth header");
  }
  const authBase64 = authHeader.split("Basic ")[1];
  const [keyId, secret] = atob(authBase64 || "").split(":");
  assert.strictEqual(keyId, credentials.keyId);
  assert.strictEqual(secret, credentials.secret);
};

export const mockGetOrganizations = (
  orgs: { id: string; name: string }[],
  credentials?: Credentials
) => {
  server.use(
    http.get(`https://${ENV0_API_URL}/organizations`, ({ request }) => {
      if (credentials) {
        assertAuth(credentials, request.headers.get("Authorization"));
      }
      return HttpResponse.json(orgs);
    })
  );
};

export const mockGetEnvironment = (
  organizationId: string,
  environments: EnvironmentModel[],
  credentials?: Credentials,
  responseDelayMs = 0
) => {
  server.use(
    http.get(`https://${ENV0_API_URL}/environments`, async ({ request }) => {
      if (credentials) {
        assertAuth(credentials, request.headers.get("Authorization"));
      }
      if (
        new URL(request.url).searchParams.get("organizationId") ===
        organizationId
      ) {
        await delay(responseDelayMs);
        return HttpResponse.json(environments);
      }
      return new HttpResponse(null, { status: 404 });
    })
  );
};

export const mockGetDeploymentStepsApiResponse = (
  steps: DeploymentStepResponse = []
) => {
  server.use(
    http.get(
      `https://${ENV0_API_URL}/deployments/:deploymentLogId/steps`,
      () => {
        return HttpResponse.json(steps);
      }
    )
  );
};

export const mockRedeployApiResponse = (
  envId: string,
  credentials: Credentials,
  onSuccess?: () => unknown,
  newDeploymentId?: string
) => {
  server.use(
    http.post(
      `https://${ENV0_API_URL}/environments/${envId}/deployments`,
      ({ request }) => {
        if (credentials) {
          assertAuth(credentials, request.headers.get("Authorization"));
        }
        onSuccess?.();
        return HttpResponse.json({
          id: newDeploymentId || "redeploy-new-deployment-id",
        });
      }
    )
  );
};

export const mockApproveApiResponse = (
  deploymentId: string,
  credentials: Credentials,
  onSuccess?: () => unknown
) => {
  server.use(
    http.put(
      `https://${ENV0_API_URL}/environments/deployments/${deploymentId}`,
      ({ request }) => {
        if (credentials) {
          assertAuth(credentials, request.headers.get("Authorization"));
        }
        onSuccess?.();
        return HttpResponse.json({});
      }
    )
  );
};

export const mockCancelApiResponse = (
  deploymentId: string,
  credentials: Credentials,
  onSuccess?: () => unknown
) => {
  server.use(
    http.put(
      `https://${ENV0_API_URL}/environments/deployments/${deploymentId}/cancel`,
      ({ request }) => {
        if (credentials) {
          assertAuth(credentials, request.headers.get("Authorization"));
        }
        onSuccess?.();
        return HttpResponse.json({});
      }
    )
  );
};
export const mockGetDeploymentApiResponse = (
  deploymentLogId: string,
  credentials: Credentials,
  deployment: { status: string },
  onSuccess?: () => unknown
) => {
  server.use(
    http.get(
      `https://${ENV0_API_URL}/environments/deployments/${deploymentLogId}`,
      ({ request }) => {
        if (credentials) {
          assertAuth(credentials, request.headers.get("Authorization"));
        }
        onSuccess?.();
        return HttpResponse.json(deployment);
      }
    )
  );
};

export const mockGetDeploymentLogApiResponse = ({
  deploymentLogId,
  deploymentLogs,
  stepName,
  credentials,
}: {
  deploymentLogId: string;
  deploymentLogs: [DeploymentStepLogsResponse, DeploymentStepLogsResponse];
  stepName: string;
  stepStartTime?: string;
  credentials?: Credentials;
}) => {
  server.use(
    http.get(
      `https://${ENV0_API_URL}/deployments/${deploymentLogId}/steps/${stepName}/log`,
      ({ request }) => {
        if (credentials) {
          assertAuth(credentials, request.headers.get("Authorization"));
        }
        const startTimeParam = new URL(request.url).searchParams.get(
          "startTime"
        );
        if (!startTimeParam) {
          return HttpResponse.json(deploymentLogs[0]);
        }
        if (startTimeParam === deploymentLogs[0].nextStartTime?.toString()) {
          return HttpResponse.json(deploymentLogs[1]);
        }
        return HttpResponse.json({});
      }
    )
  );
};

export const mockDeploymentLogsResponses = async (
  deploymentId: string,
  auth: Credentials,
  steps: {
    [stepName: string]: string[];
  },
  deploymentStatus: DeploymentStatus = DeploymentStatus.SUCCESS
) => {
  mockGetDeploymentApiResponse(deploymentId, auth, {
    status: deploymentStatus,
  });

  const stepNames = Object.keys(steps);
  mockGetDeploymentStepsApiResponse(stepNames.map((name) => ({ name }) as any));

  for (const [stepName, messages] of Object.entries(steps)) {
    const [firstMessage, ...restMessages] = messages;
    const nextStartTime = Date.now();
    mockGetDeploymentLogApiResponse({
      deploymentLogId: deploymentId,
      credentials: auth,
      stepName,
      deploymentLogs: [
        {
          events: [{ message: firstMessage } as any],
          hasMoreLogs: true,
          nextStartTime,
        },
        {
          events: restMessages.map((message) => ({ message }) as any),
          hasMoreLogs: false,
        },
      ],
    });
  }
};

export const mockAbortApiResponse = (
  deploymentId: string,
  credentials: Credentials,
  onSuccess?: () => unknown
) => {
  server.use(
    http.post(
      `https://${ENV0_API_URL}/environments/deployments/${deploymentId}/abort`,
      ({ request }) => {
        if (credentials) {
          assertAuth(credentials, request.headers.get("Authorization"));
        }
        onSuccess?.();
        return HttpResponse.json({});
      }
    )
  );
};

export const mockDestroyApiResponse = (
  envId: string,
  credentials: Credentials,
  onSuccess?: () => unknown
) => {
  server.use(
    http.post(
      `https://${ENV0_API_URL}/environments/${envId}/destroy`,
      ({ request }) => {
        if (credentials) {
          assertAuth(credentials, request.headers.get("Authorization"));
        }
        onSuccess?.();
        return HttpResponse.json({});
      }
    )
  );
};

const routeExtensionHostHttpsToMockedHttps = () => {
  const mockedHttps = process.getBuiltinModule("https");
  https.request = mockedHttps.request;
  https.get = mockedHttps.get;
};

before(() => {
  server.listen();
  routeExtensionHostHttpsToMockedHttps();
});
afterEach(() => server.resetHandlers());
after(() => server.close());
