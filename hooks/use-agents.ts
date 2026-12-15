import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import {
  createBlankAgent,
  createFromTemplate,
  deleteAgent,
  fetchAgent,
  listAgents,
  updateAgent,
  saveAgent,
  type AgentUpdate,
} from "@/modules/agents/actions";

export const agentKeys = {
  all: ["agents"] as const,
  lists: () => [...agentKeys.all, "list"] as const,
  details: () => [...agentKeys.all, "detail"] as const,
  detail: (agentId: string) => [...agentKeys.details(), agentId] as const,
};

export function useAgents() {
  return useQuery({
    queryKey: agentKeys.lists(),
    queryFn: () => listAgents(),
  });
}

export function useAgent(agentId: string | undefined) {
  return useQuery({
    queryKey: agentKeys.detail(agentId ?? ""),
    queryFn: () => fetchAgent(agentId!),
    enabled: Boolean(agentId),
  });
}

export function useCreateBlankAgent() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: () => createBlankAgent(),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: agentKeys.lists() }),
  });
}

export function useCreateAgentFromTemplate() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (templateId: string) => createFromTemplate(templateId),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: agentKeys.lists() }),
  });
}

export function useUpdateAgent() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ agentId, changes }: { agentId: string; changes: AgentUpdate }) =>
      updateAgent(agentId, changes),
    onSuccess: (_agent, { agentId }) =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: agentKeys.detail(agentId) }),
        queryClient.invalidateQueries({ queryKey: agentKeys.lists() }),
      ]),
  });
}

export function useDeleteAgent() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (agentId: string) => deleteAgent(agentId),
    onSuccess: (_deleted, agentId) => {
      queryClient.removeQueries({ queryKey: agentKeys.detail(agentId) });
      return queryClient.invalidateQueries({ queryKey: agentKeys.lists() });
    },
  });
}

export function useSaveAgent(agentId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (data: Parameters<typeof saveAgent>[1]) => saveAgent(agentId, data),
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: agentKeys.detail(agentId) }),
        queryClient.invalidateQueries({ queryKey: agentKeys.lists() }),
      ]),
  });
}
