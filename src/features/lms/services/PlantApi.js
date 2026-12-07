import api from "../../../api/axios.js";
import { extractHierarchyArray } from "../../../utils/hierarchyCascade.js";

const DEFAULT_PLANTS_FETCH_LIMIT = 1000;

// Cache for plants list to avoid redundant requests across components and page navigations
let plantsCache = null;
let plantsInFlightPromise = null;

/**
 * Wraps a shared promise with an optional per-caller AbortSignal so unmounting one
 * consumer (e.g. React StrictMode double-invoke) never cancels the underlying HTTP
 * request for other still-mounted consumers.
 */
const raceWithSignal = (promise, signal) => {
    if (!signal) return promise;
    if (signal.aborted) {
        const abortErr = new Error("Aborted");
        abortErr.name = "AbortError";
        abortErr.code = "ERR_CANCELED";
        return Promise.reject(abortErr);
    }

    return new Promise((resolve, reject) => {
        const onAbort = () => {
            const abortErr = new Error("Aborted");
            abortErr.name = "AbortError";
            abortErr.code = "ERR_CANCELED";
            reject(abortErr);
        };
        signal.addEventListener("abort", onAbort, { once: true });
        promise.then(
            (val) => {
                signal.removeEventListener("abort", onAbort);
                resolve(val);
            },
            (err) => {
                signal.removeEventListener("abort", onAbort);
                reject(err);
            }
        );
    });
};

const PLANT_REQUEST_TIMEOUT_MS = 30000;

const fetchAllPlantsFromApi = async () => {
    let firstResponse;
    try {
        firstResponse = await api.get("/lms/plants/", {
            timeout: PLANT_REQUEST_TIMEOUT_MS,
            params: { limit: DEFAULT_PLANTS_FETCH_LIMIT },
        });
    } catch (err) {
        const status = err?.response?.status;
        // Fallback cleanly if backend rejects query params on /lms/plants/
        if (status === 400 || status === 422) {
            return api.get("/lms/plants/", {
                timeout: PLANT_REQUEST_TIMEOUT_MS,
            });
        }
        throw err;
    }

    const payload = firstResponse?.data;
    const firstList = extractHierarchyArray(payload);
    const total = Number(payload?.total ?? payload?.data?.total ?? 0);

    // If the backend returned a partial paginated slice (total > received), fetch all remaining pages
    if (
        Number.isFinite(total) &&
        total > firstList.length &&
        firstList.length > 0
    ) {
        const collected = [...firstList];
        const pageSize = firstList.length;
        let skip = collected.length;
        let safety = 0;

        while (collected.length < total && safety < 20) {
            safety += 1;
            const nextRes = await api.get("/lms/plants/", {
                timeout: PLANT_REQUEST_TIMEOUT_MS,
                params: { skip, limit: pageSize },
            });
            const nextItems = extractHierarchyArray(nextRes?.data);
            if (!nextItems.length) break;
            collected.push(...nextItems);
            skip += nextItems.length;
        }

        return {
            ...firstResponse,
            data: collected,
        };
    }

    return firstResponse;
};

const PlantApi = {
    /**
     * Get all plants with in-memory caching and in-flight request deduplication.
     * @param {Object} [options]
     * @param {boolean} [options.forceRefresh=false] - Force bypass of cached data
     * @param {AbortSignal} [options.signal] - Optional per-caller AbortController signal
     * @returns {Promise<any>}
     */
    getPlants: (options = {}) => {
        const forceRefresh = options?.forceRefresh === true;
        const signal = options?.signal;

        // If cached and fresh, return cached response directly
        if (plantsCache && !forceRefresh) {
            return raceWithSignal(Promise.resolve(plantsCache), signal);
        }

        // If a request is already in-flight, reuse the shared in-flight promise
        if (plantsInFlightPromise && !forceRefresh) {
            return raceWithSignal(plantsInFlightPromise, signal);
        }

        const requestPromise = fetchAllPlantsFromApi()
            .then((res) => {
                plantsCache = res;
                return res;
            })
            .catch((err) => {
                plantsCache = null;
                throw err;
            })
            .finally(() => {
                plantsInFlightPromise = null;
            });

        plantsInFlightPromise = requestPromise;
        return raceWithSignal(requestPromise, signal);
    },

    /**
     * Invalidate cached plants data (e.g. after mutations).
     */
    clearCache: () => {
        plantsCache = null;
        plantsInFlightPromise = null;
    },

    // Create a plant
    createPlant: async (plantData) => {
        const res = await api.post("/lms/plants/", plantData);
        PlantApi.clearCache();
        return res;
    },

    // Get one plant
    getPlant: (plantId, config = {}) =>
        api.get(`/lms/plants/${plantId}`, config),

    // Update a plant
    updatePlant: async (plantId, plantData) => {
        const res = await api.put(`/lms/plants/${plantId}`, plantData);
        PlantApi.clearCache();
        return res;
    },

    // Delete a plant
    deletePlant: async (plantId) => {
        const res = await api.delete(`/lms/plants/${plantId}`);
        PlantApi.clearCache();
        return res;
    },

    // Get departments by plant
    getDepartmentsByPlant: (plantId, config = {}) =>
        api.get(`/lms/plants/${plantId}/departments`, config),
};

export default PlantApi;
