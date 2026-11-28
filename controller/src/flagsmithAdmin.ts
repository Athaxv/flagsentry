/**
 * FlagsmithAdminClient
 * FlagSentry Autonomous Canary Rollout Engine
 *
 * Provides typed interaction with Flagsmith Admin / Management API:
 * - Flag discovery for multivariate canary setups
 * - Percentage weight adjustments
 * - Support for self-hosted Flagsmith (v1 direct PATCH) and Flagsmith Cloud (v2 feature versioning)
 */

export interface FlagsmithAdminConfig {
  apiUrl?: string;
  adminToken: string;
  defaultAuthHeader?: 'Api-Key' | 'Token';
}

export interface DiscoveredMultivariateFlag {
  featureId: number;
  featureName: string;
  featureStateId: number;
  variationStateId: number;
  optionId: number;
  canaryPercent: number;
  controlValue: string;
  environmentId: number;
  environmentKey: string;
  projectId: number;
}

export interface SetCanaryWeightResult {
  success: boolean;
  featureStateId: number;
  variationStateId: number;
  optionId: number;
  canaryPercent: number;
  versionUuid?: string;
  publishedAt?: string;
  raw?: unknown;
}

export class FlagsmithAdminClient {
  private apiUrl: string;
  private adminToken: string;
  private authScheme: 'Api-Key' | 'Token';
  private envCache = new Map<string, { id: number; project: number; name: string }>();

  constructor(config: FlagsmithAdminConfig) {
    let url = config.apiUrl || process.env.FLAGSMITH_API_URL || process.env.FLAGSMITH_ADMIN_URL || 'http://localhost:8000/api/v1';
    // Trim trailing slash
    this.apiUrl = url.replace(/\/+$/, '');
    this.adminToken = config.adminToken;

    if (config.defaultAuthHeader) {
      this.authScheme = config.defaultAuthHeader;
    } else if (this.adminToken.startsWith('ser.')) {
      this.authScheme = 'Api-Key';
    } else if (/^[a-f0-9]{40}$/i.test(this.adminToken)) {
      // 40-character hex string indicates standard personal token in Flagsmith Cloud
      this.authScheme = 'Token';
    } else {
      this.authScheme = 'Api-Key';
    }
  }

  private async request<T = any>(endpoint: string, options: RequestInit = {}): Promise<T> {
    const fullUrl = `${this.apiUrl}${endpoint.startsWith('/') ? '' : '/'}${endpoint}`;
    const headers = new Headers(options.headers || {});
    headers.set('Content-Type', 'application/json');

    // First attempt with current authScheme
    headers.set('Authorization', `${this.authScheme} ${this.adminToken}`);

    let response = await fetch(fullUrl, { ...options, headers });

    // Handle auth fallback if needed (e.g. Api-Key vs Token)
    if (response.status === 401) {
      const errorText = await response.clone().text();
      const altScheme = this.authScheme === 'Api-Key' ? 'Token' : 'Api-Key';
      headers.set('Authorization', `${altScheme} ${this.adminToken}`);
      const retryResponse = await fetch(fullUrl, { ...options, headers });
      if (retryResponse.ok || retryResponse.status !== 401) {
        this.authScheme = altScheme;
        response = retryResponse;
      } else {
        throw new Error(`Flagsmith API Authentication Failed (HTTP 401): ${errorText}`);
      }
    }

    if (!response.ok) {
      const errorText = await response.text();
      let errorJson: any;
      try {
        errorJson = JSON.parse(errorText);
      } catch {
        errorJson = { detail: errorText };
      }
      const err = new Error(
        `Flagsmith API error ${response.status} on ${options.method || 'GET'} ${endpoint}: ${
          errorJson.detail || errorText
        }`
      );
      (err as any).status = response.status;
      (err as any).data = errorJson;
      throw err;
    }

    // Handle 204 No Content
    if (response.status === 204) {
      return {} as T;
    }

    return (await response.json()) as T;
  }

  /**
   * Retrieves environment metadata (id, project id, etc.)
   */
  public async getEnvironment(envKey: string): Promise<{ id: number; project: number; name: string }> {
    if (this.envCache.has(envKey)) {
      return this.envCache.get(envKey)!;
    }

    const env = await this.request<{ id: number; project: number; name: string }>(`/environments/${envKey}/`);
    this.envCache.set(envKey, { id: env.id, project: env.project, name: env.name });
    return env;
  }

  /**
   * Discovers the multivariate configuration for a feature:
   * Looks up featureStateId, variationStateId, and optionId for the 'canary' variation.
   */
  public async discoverMultivariateFlag(
    envKey: string,
    featureIdOrName: string | number
  ): Promise<DiscoveredMultivariateFlag> {
    const env = await this.getEnvironment(envKey);

    let featureId: number;
    let featureName: string;

    // Check if feature identifier is numeric or a feature name string
    if (typeof featureIdOrName === 'number' || /^\d+$/.test(String(featureIdOrName))) {
      featureId = Number(featureIdOrName);
      const feature = await this.request<{ id: number; name: string }>(
        `/projects/${env.project}/features/${featureId}/`
      );
      featureName = feature.name;
    } else {
      featureName = String(featureIdOrName);
      const searchRes = await this.request<{ results: Array<{ id: number; name: string }> }>(
        `/projects/${env.project}/features/?search=${encodeURIComponent(featureName)}`
      );
      const match = searchRes.results.find((f) => f.name === featureName);
      if (!match) {
        throw new Error(`Feature '${featureName}' not found in project ${env.project}`);
      }
      featureId = match.id;
    }

    // Fetch feature definition to inspect multivariate options
    const featureDef = await this.request<{
      id: number;
      name: string;
      initial_value: string;
      multivariate_options: Array<{
        id: number;
        string_value: string;
        default_percentage_allocation: number;
      }>;
    }>(`/projects/${env.project}/features/${featureId}/`);

    // Locate the 'canary' variation option
    let canaryOption = featureDef.multivariate_options.find(
      (opt) => opt.string_value && opt.string_value.toLowerCase() === 'canary'
    );

    // Fallback: if only 1 multivariate option exists, assume it represents canary
    if (!canaryOption && featureDef.multivariate_options.length === 1) {
      canaryOption = featureDef.multivariate_options[0];
    }

    if (!canaryOption) {
      throw new Error(
        `Feature '${featureName}' (ID: ${featureId}) does not have a 'canary' multivariate option configured. Available options: ${featureDef.multivariate_options
          .map((o) => o.string_value)
          .join(', ')}`
      );
    }

    // Query feature state for this environment
    const featureStatesRes = await this.request<{
      count: number;
      results: Array<{
        id: number;
        feature: number;
        environment: number;
        feature_state_value: string;
        multivariate_feature_state_values: Array<{
          id: number;
          multivariate_feature_option: number;
          percentage_allocation: number;
        }>;
      }>;
    }>(`/environments/${envKey}/featurestates/?feature=${featureId}`);

    if (!featureStatesRes.results || featureStatesRes.results.length === 0) {
      throw new Error(`No feature state found for feature ${featureId} in environment ${envKey}`);
    }

    const state = featureStatesRes.results[0];
    const canaryMvState = state.multivariate_feature_state_values.find(
      (v) => v.multivariate_feature_option === canaryOption.id
    );

    if (!canaryMvState) {
      throw new Error(
        `Feature state for feature ${featureId} does not include a multivariate value for option ID ${canaryOption.id}`
      );
    }

    return {
      featureId,
      featureName,
      featureStateId: state.id,
      variationStateId: canaryMvState.id,
      optionId: canaryOption.id,
      canaryPercent: canaryMvState.percentage_allocation,
      controlValue: state.feature_state_value ?? 'control',
      environmentId: env.id,
      environmentKey: envKey,
      projectId: env.project,
    };
  }

  /**
   * Updates the traffic allocation percentage for the canary variant.
   *
   * 1. Attempts direct PATCH on /environments/{envKey}/featurestates/{featureStateId}/ (self-hosted / standard v1).
   * 2. If the environment enforces v2 feature versioning, automatically performs the version create -> patch -> publish cycle.
   */
  public async setCanaryWeight(
    envKey: string,
    featureStateId: number,
    variationStateId: number,
    optionId: number,
    canaryPercent: number,
    featureId?: number
  ): Promise<SetCanaryWeightResult> {
    const payload = {
      multivariate_feature_state_values: [
        {
          id: variationStateId,
          multivariate_feature_option: optionId,
          percentage_allocation: canaryPercent,
        },
      ],
    };

    try {
      // Standard v1 direct PATCH
      const res = await this.request(`/environments/${envKey}/featurestates/${featureStateId}/`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      });

      return {
        success: true,
        featureStateId,
        variationStateId,
        optionId,
        canaryPercent,
        raw: res,
      };
    } catch (err: any) {
      // Check if this environment requires v2 feature versioning
      const errorMsg = err?.message || '';
      const isV2Versioning =
        errorMsg.includes('v2 feature versioning') ||
        (err?.data?.detail && typeof err.data.detail === 'string' && err.data.detail.includes('v2 feature versioning'));

      if (!isV2Versioning) {
        throw err;
      }

      // Execute v2 feature versioning workflow
      return await this.setCanaryWeightV2(envKey, optionId, canaryPercent, featureId);
    }
  }

  /**
   * Handles v2 feature versioning lifecycle:
   * 1. POST /environments/{envId}/features/{featureId}/versions/
   * 2. GET /environments/{envId}/features/{featureId}/versions/{uuid}/featurestates/
   * 3. PATCH state allocation
   * 4. POST /environments/{envId}/features/{featureId}/versions/{uuid}/publish/
   */
  private async setCanaryWeightV2(
    envKey: string,
    optionId: number,
    canaryPercent: number,
    featureId?: number
  ): Promise<SetCanaryWeightResult> {
    const env = await this.getEnvironment(envKey);

    // If featureId not supplied, discover it
    let resolvedFeatureId = featureId;
    if (!resolvedFeatureId) {
      const discovery = await this.discoverMultivariateFlag(
        envKey,
        process.env.FLAGSMITH_FEATURE_ID || process.env.FLAGSMITH_FEATURE_NAME || 'checkout_engine_v2'
      );
      resolvedFeatureId = discovery.featureId;
    }

    // Step 1: Create a draft feature version with descriptive audit note
    const actionLabel =
      canaryPercent === 0
        ? 'Emergency Rollback to 0% (Quarantined)'
        : `Autonomous Rollout Progression to ${canaryPercent}%`;
    const newVersion = await this.request<{ uuid: string }>(
      `/environments/${env.id}/features/${resolvedFeatureId}/versions/`,
      {
        method: 'POST',
        body: JSON.stringify({
          description: `FlagSentry: ${actionLabel} [${new Date().toISOString()}]`,
        }),
      }
    );

    // Step 2: Fetch feature states scoped to this new version
    const versionStates = await this.request<
      Array<{
        id: number;
        multivariate_feature_state_values: Array<{
          id: number;
          multivariate_feature_option: number;
          percentage_allocation: number;
        }>;
      }>
    >(`/environments/${env.id}/features/${resolvedFeatureId}/versions/${newVersion.uuid}/featurestates/`);

    if (!versionStates || versionStates.length === 0) {
      throw new Error(`Could not find feature state in newly created version ${newVersion.uuid}`);
    }

    const versionFs = versionStates[0];
    const versionMvState = versionFs.multivariate_feature_state_values.find(
      (mv) => mv.multivariate_feature_option === optionId
    );

    if (!versionMvState) {
      throw new Error(`Could not find multivariate option ${optionId} in version feature state`);
    }

    // Step 3: Patch percentage allocation on the version feature state
    const patchedState = await this.request(
      `/environments/${env.id}/features/${resolvedFeatureId}/versions/${newVersion.uuid}/featurestates/${versionFs.id}/`,
      {
        method: 'PATCH',
        body: JSON.stringify({
          multivariate_feature_state_values: [
            {
              id: versionMvState.id,
              multivariate_feature_option: optionId,
              percentage_allocation: canaryPercent,
            },
          ],
        }),
      }
    );

    // Step 4: Publish the feature version to make it live
    const publishRes = await this.request<{ live_from: string }>(
      `/environments/${env.id}/features/${resolvedFeatureId}/versions/${newVersion.uuid}/publish/`,
      {
        method: 'POST',
        body: JSON.stringify({}),
      }
    );

    return {
      success: true,
      featureStateId: versionFs.id,
      variationStateId: versionMvState.id,
      optionId,
      canaryPercent,
      versionUuid: newVersion.uuid,
      publishedAt: publishRes.live_from,
      raw: patchedState,
    };
  }
}
