import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '../..');
export const site = 'https://iris-orion.github.io/onemorethink/';
export const docs = [
  { dir: 'classical-control', title: '传统控制理论讲义', other: 'motor-control', otherTitle: '电机控制讲义',
    description: '传递函数、稳定性、根轨迹、性能极限、PID、数字实现和动量轮平衡，带推导、练习和交互图。',
    preset: { 'feedback-i': 6, 'pendulum-b': 1 } }, // PDF 静态图里比默认值更有代表性的参数
  { dir: 'motor-control', title: '电机控制讲义', other: 'classical-control', otherTitle: '传统控制理论讲义',
    description: '电机模型、功率级与采样、电流环、速度环、FOC、角度估计、调试，以及执行器极限对平衡系统的影响，带推导、练习和交互图。',
    preset: {} },
];
