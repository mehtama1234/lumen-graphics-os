import type { AssetKind, ProductName } from './types';

export interface GoldenAssetFallback {
  product: ProductName;
  name: string;
  kind: AssetKind;
  input_sha256: string;
  openusd_uri: string;
}

export const GOLDEN_ASSET_FALLBACKS: Record<ProductName, GoldenAssetFallback> = {
  surface: {
    product: 'surface',
    name: 'Golden Surface Mesh',
    kind: 'mesh',
    input_sha256: 'b48a79852af20863cd49758a74ac560aa620ba8a0f8bb856306c2b23379b235e',
    openusd_uri: 'usd://lumen/golden/surface.usda',
  },
  contact: {
    product: 'contact',
    name: 'Golden Contact Cloth',
    kind: 'scene',
    input_sha256: '524a16b42d4f72fcc7f3d1f22d127f0b7456cde1ad7b6f54dc2834c8a91efb9d',
    openusd_uri: 'usd://lumen/golden/contact.usda',
  },
  shader: {
    product: 'shader',
    name: 'Golden Shader Cornell',
    kind: 'material',
    input_sha256: '23f6bb17e7f3eb41f38741ee488e968964e24d221bf963f84c9b27da8cadb7e8',
    openusd_uri: 'usd://lumen/golden/shader.usda',
  },
  motion: {
    product: 'motion',
    name: 'Golden Motion Rig',
    kind: 'motion',
    input_sha256: 'ef943cd176f9259de59d90cdf76f62c3f92291b0401973418b9e3f630657dc5e',
    openusd_uri: 'usd://lumen/golden/motion.usda',
  },
  twin: {
    product: 'twin',
    name: 'Golden Digital Twin',
    kind: 'twin',
    input_sha256: '65020098db1a54453e5a58c542cba71e3e62d227447dcfdd4c033e60e4901934',
    openusd_uri: 'usd://lumen/golden/twin.usda',
  },
};

export const GOLDEN_SIGHTLINE_PEER_SHA256 =
  '6a2e462fbff1eb4f853589fd914a98582f0e9a75e2e34138be4b33ee398724aa';
