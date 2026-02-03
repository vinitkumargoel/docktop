import { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm, useFieldArray, Controller } from 'react-hook-form';
import {
  ArrowLeft,
  Plus,
  Trash2,
  Loader2,
} from 'lucide-react';

import { PageHeader } from '@/components/layout';
import {
  Button,
  Input,
  Label,
  Card,
  CardHeader,
  CardTitle,
  CardContent,
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
} from '@/components/ui';
import { api } from '@/services/api';
import type { CreateContainerRequest, Network, Image } from '@/types';

interface PortMapping {
  containerPort: string;
  hostPort: string;
  protocol: 'tcp' | 'udp';
}

interface EnvVariable {
  key: string;
  value: string;
}

interface VolumeMount {
  hostPath: string;
  containerPath: string;
  mode: 'rw' | 'ro';
}

interface FormData {
  name: string;
  image: string;
  ports: PortMapping[];
  environment: EnvVariable[];
  volumes: VolumeMount[];
  network: string;
  cpuLimit: string;
  memoryLimit: string;
  restartPolicy: 'no' | 'always' | 'unless-stopped' | 'on-failure';
  command: string;
}

// Dynamic field array row component for ports
function PortRow({
  index,
  control,
  register,
  remove,
}: {
  index: number;
  control: any;
  register: any;
  remove: (index: number) => void;
}) {
  return (
    <div className="flex items-end gap-2">
      <div className="flex-1">
        <Label className="text-xs">Host Port</Label>
        <Input
          {...register(`ports.${index}.hostPort`)}
          placeholder="8080"
          type="number"
        />
      </div>
      <div className="flex-1">
        <Label className="text-xs">Container Port</Label>
        <Input
          {...register(`ports.${index}.containerPort`)}
          placeholder="80"
          type="number"
        />
      </div>
      <div className="w-24">
        <Label className="text-xs">Protocol</Label>
        <Controller
          name={`ports.${index}.protocol`}
          control={control}
          render={({ field }) => (
            <Select value={field.value} onValueChange={field.onChange}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="tcp">TCP</SelectItem>
                <SelectItem value="udp">UDP</SelectItem>
              </SelectContent>
            </Select>
          )}
        />
      </div>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        onClick={() => remove(index)}
        className="text-destructive hover:text-destructive"
      >
        <Trash2 className="h-4 w-4" />
      </Button>
    </div>
  );
}

// Dynamic field array row component for environment variables
function EnvRow({
  index,
  register,
  remove,
}: {
  index: number;
  register: any;
  remove: (index: number) => void;
}) {
  return (
    <div className="flex items-end gap-2">
      <div className="flex-1">
        <Label className="text-xs">Key</Label>
        <Input
          {...register(`environment.${index}.key`)}
          placeholder="VARIABLE_NAME"
        />
      </div>
      <div className="flex-1">
        <Label className="text-xs">Value</Label>
        <Input
          {...register(`environment.${index}.value`)}
          placeholder="value"
        />
      </div>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        onClick={() => remove(index)}
        className="text-destructive hover:text-destructive"
      >
        <Trash2 className="h-4 w-4" />
      </Button>
    </div>
  );
}

// Dynamic field array row component for volumes
function VolumeRow({
  index,
  control,
  register,
  remove,
}: {
  index: number;
  control: any;
  register: any;
  remove: (index: number) => void;
}) {
  return (
    <div className="flex items-end gap-2">
      <div className="flex-1">
        <Label className="text-xs">Host Path</Label>
        <Input
          {...register(`volumes.${index}.hostPath`)}
          placeholder="/host/path"
        />
      </div>
      <div className="flex-1">
        <Label className="text-xs">Container Path</Label>
        <Input
          {...register(`volumes.${index}.containerPath`)}
          placeholder="/container/path"
        />
      </div>
      <div className="w-28">
        <Label className="text-xs">Mode</Label>
        <Controller
          name={`volumes.${index}.mode`}
          control={control}
          render={({ field }) => (
            <Select value={field.value} onValueChange={field.onChange}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="rw">Read/Write</SelectItem>
                <SelectItem value="ro">Read Only</SelectItem>
              </SelectContent>
            </Select>
          )}
        />
      </div>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        onClick={() => remove(index)}
        className="text-destructive hover:text-destructive"
      >
        <Trash2 className="h-4 w-4" />
      </Button>
    </div>
  );
}

export function CreateContainerPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [imageSearch, setImageSearch] = useState('');
  const [showImageSuggestions, setShowImageSuggestions] = useState(false);

  const {
    register,
    control,
    handleSubmit,
    setValue,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<FormData>({
    defaultValues: {
      name: '',
      image: '',
      ports: [],
      environment: [],
      volumes: [],
      network: '',
      cpuLimit: '',
      memoryLimit: '',
      restartPolicy: 'no',
      command: '',
    },
  });

  const {
    fields: portFields,
    append: appendPort,
    remove: removePort,
  } = useFieldArray({ control, name: 'ports' });

  const {
    fields: envFields,
    append: appendEnv,
    remove: removeEnv,
  } = useFieldArray({ control, name: 'environment' });

  const {
    fields: volumeFields,
    append: appendVolume,
    remove: removeVolume,
  } = useFieldArray({ control, name: 'volumes' });

  // Fetch available networks
  const { data: networksData } = useQuery<{ networks: Network[]; total: number }>({
    queryKey: ['networks'],
    queryFn: async () => {
      const response = await api.get('/networks');
      return response.data;
    },
  });
  const networks = networksData?.networks ?? [];

  // Fetch available images for autocomplete
  const { data: imagesData } = useQuery<{ images: Image[]; total: number }>({
    queryKey: ['images'],
    queryFn: async () => {
      const response = await api.get('/images');
      return response.data;
    },
  });
  const images = imagesData?.images ?? [];

  // Filter images for autocomplete
  const filteredImages = images
    .flatMap((img) => img.repoTags)
    .filter((tag) => tag && tag !== '<none>:<none>')
    .filter((tag) => tag.toLowerCase().includes(imageSearch.toLowerCase()))
    .slice(0, 10);

  // Create container mutation
  const createMutation = useMutation({
    mutationFn: async (data: CreateContainerRequest) => {
      const response = await api.post('/containers', data);
      return response.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['containers'] });
      navigate('/containers');
    },
  });

  const onSubmit = (data: FormData) => {
    // Transform form data to API format
    const request: CreateContainerRequest = {
      name: data.name,
      image: data.image,
    };

    // Add ports if any
    if (data.ports.length > 0) {
      request.ports = data.ports
        .filter((p) => p.containerPort)
        .map((p) => ({
          containerPort: parseInt(p.containerPort, 10),
          hostPort: p.hostPort ? parseInt(p.hostPort, 10) : undefined,
          protocol: p.protocol,
        }));
    }

    // Add volumes if any
    if (data.volumes.length > 0) {
      request.volumes = data.volumes
        .filter((v) => v.hostPath && v.containerPath)
        .map((v) => ({
          hostPath: v.hostPath,
          containerPath: v.containerPath,
          mode: v.mode,
        }));
    }

    // Add environment variables if any
    if (data.environment.length > 0) {
      request.environment = data.environment
        .filter((e) => e.key)
        .reduce((acc, e) => {
          acc[e.key] = e.value;
          return acc;
        }, {} as Record<string, string>);
    }

    // Add network if selected
    if (data.network) {
      request.networks = [data.network];
    }

    // Add restart policy
    request.restart = data.restartPolicy;

    // Add command if provided
    if (data.command) {
      request.command = data.command.split(' ').filter(Boolean);
    }

    createMutation.mutate(request);
  };

  const currentImage = watch('image');

  return (
    <div className="p-6">
      <PageHeader
        title="Create Container"
        description="Deploy a new Docker container"
        actions={
          <Button variant="outline" asChild>
            <Link to="/containers">
              <ArrowLeft className="mr-2 h-4 w-4" />
              Back
            </Link>
          </Button>
        }
      />

      <form onSubmit={handleSubmit(onSubmit)}>
        <div className="grid gap-6 max-w-4xl">
          {/* Basic Configuration */}
          <Card>
            <CardHeader>
              <CardTitle>Basic Configuration</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              {/* Container Name */}
              <div className="space-y-2">
                <Label htmlFor="name">Container Name</Label>
                <Input
                  id="name"
                  {...register('name', { required: 'Container name is required' })}
                  placeholder="my-container"
                />
                {errors.name && (
                  <p className="text-sm text-destructive">{errors.name.message}</p>
                )}
              </div>

              {/* Image */}
              <div className="space-y-2">
                <Label htmlFor="image">Image</Label>
                <div className="relative">
                  <Input
                    id="image"
                    {...register('image', { required: 'Image is required' })}
                    placeholder="nginx:latest"
                    value={currentImage}
                    onChange={(e) => {
                      setValue('image', e.target.value);
                      setImageSearch(e.target.value);
                      setShowImageSuggestions(true);
                    }}
                    onFocus={() => setShowImageSuggestions(true)}
                    onBlur={() => setTimeout(() => setShowImageSuggestions(false), 200)}
                    autoComplete="off"
                  />
                  {showImageSuggestions && filteredImages.length > 0 && (
                    <div className="absolute z-10 w-full mt-1 bg-popover border rounded-md shadow-md max-h-60 overflow-auto">
                      {filteredImages.map((tag) => (
                        <button
                          key={tag}
                          type="button"
                          className="w-full px-3 py-2 text-left text-sm hover:bg-accent focus:bg-accent outline-none"
                          onClick={() => {
                            setValue('image', tag);
                            setImageSearch(tag);
                            setShowImageSuggestions(false);
                          }}
                        >
                          {tag}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
                {errors.image && (
                  <p className="text-sm text-destructive">{errors.image.message}</p>
                )}
                <p className="text-xs text-muted-foreground">
                  Enter an image name (e.g., nginx:latest) or select from available images
                </p>
              </div>

              {/* Command */}
              <div className="space-y-2">
                <Label htmlFor="command">Command (optional)</Label>
                <Input
                  id="command"
                  {...register('command')}
                  placeholder="/bin/sh -c 'echo hello'"
                />
                <p className="text-xs text-muted-foreground">
                  Override the default command. Separate arguments with spaces.
                </p>
              </div>
            </CardContent>
          </Card>

          {/* Port Mappings */}
          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle>Port Mappings</CardTitle>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => appendPort({ containerPort: '', hostPort: '', protocol: 'tcp' })}
              >
                <Plus className="mr-2 h-4 w-4" />
                Add Port
              </Button>
            </CardHeader>
            <CardContent className="space-y-4">
              {portFields.length === 0 ? (
                <p className="text-sm text-muted-foreground text-center py-4">
                  No port mappings configured. Click "Add Port" to expose container ports.
                </p>
              ) : (
                portFields.map((field, index) => (
                  <PortRow
                    key={field.id}
                    index={index}
                    control={control}
                    register={register}
                    remove={removePort}
                  />
                ))
              )}
            </CardContent>
          </Card>

          {/* Environment Variables */}
          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle>Environment Variables</CardTitle>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => appendEnv({ key: '', value: '' })}
              >
                <Plus className="mr-2 h-4 w-4" />
                Add Variable
              </Button>
            </CardHeader>
            <CardContent className="space-y-4">
              {envFields.length === 0 ? (
                <p className="text-sm text-muted-foreground text-center py-4">
                  No environment variables configured. Click "Add Variable" to set environment variables.
                </p>
              ) : (
                envFields.map((field, index) => (
                  <EnvRow
                    key={field.id}
                    index={index}
                    register={register}
                    remove={removeEnv}
                  />
                ))
              )}
            </CardContent>
          </Card>

          {/* Volume Mounts */}
          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle>Volume Mounts</CardTitle>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => appendVolume({ hostPath: '', containerPath: '', mode: 'rw' })}
              >
                <Plus className="mr-2 h-4 w-4" />
                Add Volume
              </Button>
            </CardHeader>
            <CardContent className="space-y-4">
              {volumeFields.length === 0 ? (
                <p className="text-sm text-muted-foreground text-center py-4">
                  No volume mounts configured. Click "Add Volume" to mount host directories or volumes.
                </p>
              ) : (
                volumeFields.map((field, index) => (
                  <VolumeRow
                    key={field.id}
                    index={index}
                    control={control}
                    register={register}
                    remove={removeVolume}
                  />
                ))
              )}
            </CardContent>
          </Card>

          {/* Network Configuration */}
          <Card>
            <CardHeader>
              <CardTitle>Network Configuration</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="network">Network</Label>
                <Controller
                  name="network"
                  control={control}
                  render={({ field }) => (
                    <Select value={field.value} onValueChange={field.onChange}>
                      <SelectTrigger>
                        <SelectValue placeholder="Select a network (optional)" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="">Default (bridge)</SelectItem>
                        {networks.map((network) => (
                          <SelectItem key={network.id} value={network.name}>
                            {network.name} ({network.driver})
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                />
              </div>
            </CardContent>
          </Card>

          {/* Resource Limits */}
          <Card>
            <CardHeader>
              <CardTitle>Resource Limits</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="cpuLimit">CPU Limit</Label>
                  <Input
                    id="cpuLimit"
                    {...register('cpuLimit')}
                    placeholder="1.0"
                  />
                  <p className="text-xs text-muted-foreground">
                    Number of CPUs (e.g., 0.5 for half a CPU, 2 for two CPUs)
                  </p>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="memoryLimit">Memory Limit</Label>
                  <Input
                    id="memoryLimit"
                    {...register('memoryLimit')}
                    placeholder="512m"
                  />
                  <p className="text-xs text-muted-foreground">
                    Memory limit (e.g., 512m, 1g)
                  </p>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Restart Policy */}
          <Card>
            <CardHeader>
              <CardTitle>Restart Policy</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-2">
                <Label htmlFor="restartPolicy">Policy</Label>
                <Controller
                  name="restartPolicy"
                  control={control}
                  render={({ field }) => (
                    <Select value={field.value} onValueChange={field.onChange}>
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="no">No (default)</SelectItem>
                        <SelectItem value="always">Always</SelectItem>
                        <SelectItem value="unless-stopped">Unless Stopped</SelectItem>
                        <SelectItem value="on-failure">On Failure</SelectItem>
                      </SelectContent>
                    </Select>
                  )}
                />
                <p className="text-xs text-muted-foreground">
                  Configure when the container should automatically restart
                </p>
              </div>
            </CardContent>
          </Card>

          {/* Form Actions */}
          <Card>
            <CardContent className="pt-6">
              <div className="flex justify-end gap-4">
                <Button type="button" variant="outline" asChild>
                  <Link to="/containers">Cancel</Link>
                </Button>
                <Button
                  type="submit"
                  disabled={isSubmitting || createMutation.isPending}
                >
                  {(isSubmitting || createMutation.isPending) && (
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  )}
                  Create Container
                </Button>
              </div>
              {createMutation.isError && (
                <p className="mt-4 text-sm text-destructive text-center">
                  Failed to create container. Please check your configuration and try again.
                </p>
              )}
            </CardContent>
          </Card>
        </div>
      </form>
    </div>
  );
}

export default CreateContainerPage;
