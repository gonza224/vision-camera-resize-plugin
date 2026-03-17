import * as React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import {
  Camera,
  useCameraDevice,
  useCameraPermission,
  useFrameProcessor,
} from 'react-native-vision-camera';
import { Options, useResizePlugin } from 'vision-camera-resize-plugin';
import {
  Skia,
  Image,
  SkData,
  Canvas,
  SkImage,
} from '@shopify/react-native-skia';
import { useRunOnJS, useSharedValue } from 'react-native-worklets-core';
import { createSkiaImageFromData } from './SkiaUtils';

type PixelFormat = Options<'uint8'>['pixelFormat'];

const WIDTH = 320;
const HEIGHT = 320;
const DISPLAY_SIZE = 500;
const TARGET_TYPE = 'uint8' as const;
const TARGET_FORMAT: PixelFormat = 'rgba';

export default function App() {
  const permission = useCameraPermission();
  const device = useCameraDevice('back');

  const [previewImage, setPreviewImage] = React.useState<SkImage | null>(null);

  const lastUpdate = useSharedValue(0);

  React.useEffect(() => {
    permission.requestPermission();
  }, [permission]);

  const plugin = useResizePlugin();

  const updatePreviewImageFromData = useRunOnJS(
    (data: SkData, pixelFormat: PixelFormat) => {
      const image = createSkiaImageFromData(data, WIDTH, HEIGHT, pixelFormat);
      setPreviewImage((prev) => {
        prev?.dispose();
        return image;
      });
      data.dispose();
    },
    []
  );

  const frameProcessor = useFrameProcessor(
    (frame) => {
      'worklet';

      const now = performance.now();
      if (now - lastUpdate.value < 5000) return;
      lastUpdate.value = now;

      const start = performance.now();
      const result = plugin.resize(frame, {
        scale: { width: WIDTH, height: HEIGHT },
        rotation: '90deg',
        padding: { color: [0, 0, 0] },
        dataType: TARGET_TYPE,
        pixelFormat: TARGET_FORMAT,
      });

      console.log(
        `frame: ${frame.width}x${frame.height} → result: ${result.length} bytes (expected: ${WIDTH * HEIGHT * 4})`
      );

      const data = Skia.Data.fromBytes(result);
      updatePreviewImageFromData(data, TARGET_FORMAT);
      const end = performance.now();
      console.log(`Resize took ${(end - start).toFixed(2)}ms`);
    },
    [updatePreviewImageFromData]
  );

  if (!permission.hasPermission) {
    return (
      <View style={styles.container}>
        <Text onPress={permission.requestPermission}>Grant Permission</Text>
      </View>
    );
  }

  if (device == null) {
    return (
      <View style={styles.container}>
        <Text style={{ color: '#fff' }}>No camera device found</Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <Camera
        device={device}
        style={styles.camera}
        isActive={true}
        pixelFormat="yuv"
        frameProcessor={frameProcessor}
      />
      <View style={styles.canvasWrapper}>
        <Text style={styles.label}>{WIDTH}x{HEIGHT} padded output (updates every 5s)</Text>
        <Canvas style={{ width: DISPLAY_SIZE, height: DISPLAY_SIZE }}>
          <Image
            image={previewImage}
            x={0}
            y={0}
            width={DISPLAY_SIZE}
            height={DISPLAY_SIZE}
            fit="fill"
          />
        </Canvas>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    flexDirection: 'column',
    backgroundColor: '#000',
  },
  camera: {
    flex: 1,
    width: '100%',
  },
  canvasWrapper: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: {
    color: '#fff',
    marginBottom: 8,
    fontSize: 12,
  },
});