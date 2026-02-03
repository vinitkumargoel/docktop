// ==========================================
// User Types
// ==========================================

export interface User {
  id: string;
  email: string;
  username: string;
  role: 'admin' | 'user' | 'viewer';
  avatar?: string;
  createdAt: string;
  updatedAt: string;
}

export interface AuthCredentials {
  username: string;
  password: string;
}

export interface AuthResponse {
  user: User;
  token: string;
  refreshToken?: string;
  expiresAt: string;
}

// ==========================================
// Container Types
// ==========================================

export type ContainerStatus = 
  | 'running' 
  | 'stopped' 
  | 'paused' 
  | 'restarting' 
  | 'exited' 
  | 'dead' 
  | 'created';

export interface ContainerPort {
  privatePort: number;
  publicPort?: number;
  type: 'tcp' | 'udp';
  ip?: string;
}

export interface ContainerMount {
  type: 'bind' | 'volume' | 'tmpfs';
  source: string;
  destination: string;
  mode: string;
  rw: boolean;
}

export interface ContainerNetwork {
  networkId: string;
  endpointId: string;
  gateway: string;
  ipAddress: string;
  macAddress: string;
}

export interface Container {
  id: string;
  name: string;
  image: string;
  imageId: string;
  command: string;
  created: string;
  status: string;
  state: ContainerStatus;
  ports: ContainerPort[];
  mounts: ContainerMount[];
  networks: Record<string, ContainerNetwork>;
  labels: Record<string, string>;
  sizeRw?: number;
  sizeRootFs?: number;
}

export interface ContainerStats {
  cpuPercent: number;
  memoryUsage: number;
  memoryLimit: number;
  memoryPercent: number;
  networkRx: number;
  networkTx: number;
  blockRead: number;
  blockWrite: number;
}

export interface ContainerLogs {
  stdout: string;
  stderr: string;
  timestamp?: string;
}

export interface CreateContainerRequest {
  name: string;
  image: string;
  ports?: Array<{
    containerPort: number;
    hostPort?: number;
    protocol?: 'tcp' | 'udp';
  }>;
  volumes?: Array<{
    hostPath: string;
    containerPath: string;
    mode?: 'rw' | 'ro';
  }>;
  environment?: Record<string, string>;
  networks?: string[];
  restart?: 'no' | 'always' | 'unless-stopped' | 'on-failure';
  command?: string[];
  labels?: Record<string, string>;
}

// ==========================================
// Image Types
// ==========================================

export interface Image {
  id: string;
  repoTags: string[];
  repoDigests: string[];
  created: string;
  size: number;
  virtualSize: number;
  sharedSize: number;
  labels: Record<string, string>;
  containers: number;
}

export interface ImageLayer {
  id: string;
  created: string;
  createdBy: string;
  size: number;
  comment?: string;
}

export interface PullImageRequest {
  image: string;
  tag?: string;
}

export interface BuildImageRequest {
  dockerfile: string;
  tags: string[];
  buildArgs?: Record<string, string>;
  noCache?: boolean;
}

// ==========================================
// Volume Types
// ==========================================

export interface Volume {
  name: string;
  driver: string;
  mountpoint: string;
  createdAt: string;
  status?: Record<string, string>;
  labels: Record<string, string>;
  scope: 'local' | 'global';
  options?: Record<string, string>;
  usageData?: {
    size: number;
    refCount: number;
  };
}

export interface CreateVolumeRequest {
  name: string;
  driver?: string;
  driverOpts?: Record<string, string>;
  labels?: Record<string, string>;
}

// ==========================================
// Network Types
// ==========================================

export interface NetworkIPAMConfig {
  subnet: string;
  gateway: string;
  ipRange?: string;
}

export interface NetworkIPAM {
  driver: string;
  config: NetworkIPAMConfig[];
  options?: Record<string, string>;
}

export interface NetworkContainer {
  name: string;
  endpointId: string;
  macAddress: string;
  ipv4Address: string;
  ipv6Address?: string;
}

export interface Network {
  id: string;
  name: string;
  driver: string;
  scope: 'local' | 'swarm' | 'global';
  enableIPv6: boolean;
  internal: boolean;
  attachable: boolean;
  ingress: boolean;
  ipam: NetworkIPAM;
  containers: Record<string, NetworkContainer>;
  options: Record<string, string>;
  labels: Record<string, string>;
  created: string;
}

export interface CreateNetworkRequest {
  name: string;
  driver?: string;
  internal?: boolean;
  attachable?: boolean;
  ipam?: {
    driver?: string;
    config?: NetworkIPAMConfig[];
  };
  labels?: Record<string, string>;
}

// ==========================================
// Stack Types (Docker Compose)
// ==========================================

export type StackStatus = 'running' | 'partial' | 'stopped' | 'error';

export interface StackService {
  name: string;
  image: string;
  replicas: number;
  runningReplicas: number;
  ports: ContainerPort[];
  status: ContainerStatus;
}

export interface Stack {
  id: string;
  name: string;
  status: StackStatus;
  services: StackService[];
  composeFile: string;
  projectDir: string;
  createdAt: string;
  updatedAt: string;
}

export interface CreateStackRequest {
  name: string;
  composeFile: string;
  environment?: Record<string, string>;
}

export interface UpdateStackRequest {
  composeFile?: string;
  environment?: Record<string, string>;
}

// ==========================================
// Marketplace Types
// ==========================================

export type MarketplaceCategory = 
  | 'databases'
  | 'web-servers'
  | 'monitoring'
  | 'storage'
  | 'development'
  | 'networking'
  | 'security'
  | 'messaging'
  | 'other';

export interface MarketplaceAppPort {
  container: number;
  host?: number;
  protocol?: 'tcp' | 'udp';
  description?: string;
}

export interface MarketplaceAppVolume {
  container: string;
  description?: string;
  required?: boolean;
}

export interface MarketplaceAppEnvVar {
  name: string;
  description: string;
  default?: string;
  required?: boolean;
  secret?: boolean;
}

export interface MarketplaceApp {
  id: string;
  name: string;
  slug: string;
  description: string;
  longDescription?: string;
  image: string;
  logo?: string;
  categories: MarketplaceCategory[];
  version: string;
  maintainer: string;
  website?: string;
  documentation?: string;
  repository?: string;
  ports: MarketplaceAppPort[];
  volumes: MarketplaceAppVolume[];
  environment: MarketplaceAppEnvVar[];
  composeTemplate?: string;
  popularity: number;
  featured: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface DeployMarketplaceAppRequest {
  appId: string;
  name: string;
  ports?: Record<number, number>;
  volumes?: Record<string, string>;
  environment?: Record<string, string>;
}

// ==========================================
// API Response Types
// ==========================================

export interface ApiResponse<T> {
  data: T;
  message?: string;
  timestamp: string;
}

export interface ApiError {
  error: string;
  message: string;
  statusCode: number;
  details?: Record<string, unknown>;
}

export interface PaginatedResponse<T> {
  data: T[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPreviousPage: boolean;
}

export interface PaginationParams {
  page?: number;
  pageSize?: number;
  sortBy?: string;
  sortOrder?: 'asc' | 'desc';
}

export interface FilterParams {
  search?: string;
  status?: string;
  labels?: Record<string, string>;
}

// ==========================================
// System Types
// ==========================================

export interface DockerInfo {
  id: string;
  containers: number;
  containersRunning: number;
  containersPaused: number;
  containersStopped: number;
  images: number;
  driver: string;
  memoryLimit: boolean;
  cpuCfsPeriod: boolean;
  cpuCfsQuota: boolean;
  oomKillDisable: boolean;
  serverVersion: string;
  operatingSystem: string;
  architecture: string;
  ncpu: number;
  memTotal: number;
}

export interface SystemStats {
  cpuUsage: number;
  memoryUsage: number;
  memoryTotal: number;
  diskUsage: number;
  diskTotal: number;
  networkRx: number;
  networkTx: number;
  containersRunning: number;
  containersStopped: number;
  imagesCount: number;
  volumesCount: number;
  networksCount: number;
}

// ==========================================
// Settings Types
// ==========================================

export interface Settings {
  dockerHost: string;
  refreshInterval: number;
  theme: 'light' | 'dark' | 'system';
  notifications: {
    enabled: boolean;
    containerEvents: boolean;
    systemAlerts: boolean;
  };
  security: {
    sessionTimeout: number;
    requireMfa: boolean;
  };
}

// ==========================================
// Event Types
// ==========================================

export interface DockerEvent {
  id: string;
  type: 'container' | 'image' | 'volume' | 'network' | 'daemon';
  action: string;
  actor: {
    id: string;
    attributes: Record<string, string>;
  };
  time: number;
  timeNano: number;
}

// ==========================================
// Utility Types
// ==========================================

export type DeepPartial<T> = {
  [P in keyof T]?: T[P] extends object ? DeepPartial<T[P]> : T[P];
};

export type Nullable<T> = T | null;

export type Optional<T, K extends keyof T> = Omit<T, K> & Partial<Pick<T, K>>;
