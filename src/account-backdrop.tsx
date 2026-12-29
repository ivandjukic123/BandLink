import { LinearGradient } from 'expo-linear-gradient';
import { useVideoPlayer, VideoView } from 'expo-video';
import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { FadeInUp } from 'react-native-reanimated';
import { colors } from './theme';

const video = require('../assets/login-bg.mp4');
const entrance = FadeInUp.springify().damping(15).stiffness(100);

export function AccountBackdrop() {
  const player = useVideoPlayer(video, (instance) => {
    instance.loop = true;
    instance.muted = true;
  });

  useEffect(() => {
    player.play();
  }, [player]);

  return <View pointerEvents="none" aria-hidden style={StyleSheet.absoluteFill}>
    <LinearGradient colors={[colors.stage, colors.raisin, '#733961']} style={StyleSheet.absoluteFill} />
    <Animated.View entering={entrance} style={StyleSheet.absoluteFill}>
      <VideoView player={player} style={StyleSheet.absoluteFill} contentFit="cover"
        nativeControls={false} playsInline allowsPictureInPicture={false} surfaceType="textureView" />
      <LinearGradient colors={['#08080935', '#10091680', '#190C1BA8', '#190C1B38']}
        locations={[0, 0.28, 0.8, 1]} style={StyleSheet.absoluteFill} />
    </Animated.View>
  </View>;
}
