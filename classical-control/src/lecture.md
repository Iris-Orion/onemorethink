# 传统控制理论讲义

从微分方程到电机控制，再到平衡机器人

本讲义覆盖经典控制的核心内容：传递函数、时域与频域响应、稳定性、根轨迹、性能极限、PID、数字实现，最后落到电机的级联控制、FOC 和一个倒立摆系统。结论都给出推导，或者说明省略了哪一步。需要的基础是微积分、复数和一点线性代数，不需要先学过控制。

内容的取舍和顺序参考了 Texas Instruments 的 Control Theory Seminar（Richard Poley）和 Motor Control Training Series（Dave Wilson），对应关系和原始链接见[附录 A](#附录a)。文字、推导和图都是重新写的。

讲义有网页和 PDF 两种形式，内容相同。网页版的图可以拖动滑块，曲线由浏览器现场求解模型得到，建议先猜结果，再拖动验证。PDF 版的图固定在一组代表参数，练习答案已展开，每张图下有对应的在线链接。

全文使用同一台电机作为例子，参数是为了计算方便选定的示例值：

| 量 | 符号 | 数值 |
|---|---|---|
| 绕组电阻 | $R$ | $0.4\ \Omega$ |
| 绕组电感 | $L$ | $0.6\ \mathrm{mH}$ |
| 转矩常数 | $K_t$ | $0.06\ \mathrm{N\,m/A}$ |
| 转动惯量 | $J$ | $2\times10^{-4}\ \mathrm{kg\,m^2}$ |
| 极对数、永磁磁链（第 11 章） | $p,\ \lambda$ | $4,\ 0.01\ \mathrm{Wb}$ |

字母 $L$ 同时是电感和开环传递函数的惯用记号。本文把开环传递函数写成 $L(s)$，电感在上下文中单独出现。

## 1 从微分方程到传递函数

### 1.1 一台直流电机

控制的第一步是写出对象的方程。直流电机有两条物理定律。电路方面，外加电压等于电阻压降、电感压降与反电动势之和；机械方面，转矩之和等于惯量乘角加速度：

$$
\begin{aligned}
v &= R\,i + L\,\frac{di}{dt} + K_e\,\omega,\\
J\,\frac{d\omega}{dt} &= K_t\, i - B\,\omega - T_L .
\end{aligned}\tag{1.1}
$$

这里 $B$ 是粘性摩擦系数，$T_L$ 是负载转矩。在国际单位制下 $K_e=K_t$，原因是能量守恒：反电动势吸收的电功率 $K_e\omega i$ 必须等于输出的机械功率 $K_t i\,\omega$。

两个方程互相耦合。电流产生转矩使转速上升，转速通过反电动势反过来压低电流。这是一个物理上天然存在的反馈回路，后面会用同一套工具分析它。

### 1.2 线性化

真实系统大多是非线性的，$\dot x=f(x,u)$。取一个平衡点 $f(x_0,u_0)=0$，令 $x=x_0+\delta x$，$u=u_0+\delta u$，一阶 Taylor 展开得

$$
\dot{\delta x} = A\,\delta x + B\,\delta u,\qquad
A=\left.\frac{\partial f}{\partial x}\right|_{(x_0,u_0)},\quad
B=\left.\frac{\partial f}{\partial u}\right|_{(x_0,u_0)} .\tag{1.2}
$$

以倒立摆为例，$\ddot\theta=\frac{g}{l}\sin\theta-\frac{1}{ml^2}\tau$。在 $\theta=0$ 附近 $\sin\theta\approx\theta$，得到 $\ddot\theta=\frac{g}{l}\theta-\frac{1}{ml^2}\tau$；在下垂位置 $\theta=\pi$ 附近，$\sin(\pi+\delta)\approx-\delta$，重力项变号。同一个摆，在两个平衡点得到一个不稳定、一个振荡的线性模型。

线性化何时可信由 Lyapunov 间接法回答：若 $A$ 的特征值都有负实部，原非线性系统在该平衡点局部渐近稳定；若有特征值实部为正，则不稳定；若有特征值恰在虚轴上而其余在左半平面，线性化不能下结论。

### 1.3 线性时不变系统与卷积

设系统 $\mathcal G$ 满足线性（叠加原理）和时不变性（输入延迟多少，输出就延迟多少）。记 $g(t)$ 为单位冲激 $\delta(t)$ 的响应。任何输入都可以写成冲激的叠加 $u(t)=\int u(\tau)\,\delta(t-\tau)\,d\tau$，对两边作用 $\mathcal G$，先用线性把 $\mathcal G$ 移进积分，再用时不变性得

$$
y(t)=\int_0^{t} g(t-\tau)\,u(\tau)\,d\tau .\tag{1.3}
$$

积分上限是 $t$，因为因果系统的 $g$ 在负时间为零。**一个 LTI 系统由它的冲激响应完全确定。** 这是后面所有方法成立的前提。

### 1.4 Laplace 变换

卷积难算，所以换一组基。指数函数 $e^{st}$ 是 LTI 系统的特征函数：把 $u=e^{st}$（$t$ 从 $-\infty$ 开始）代入卷积，

$$
y(t)=\int_0^\infty g(\tau)e^{s(t-\tau)}d\tau = \underbrace{\left(\int_0^\infty g(\tau)e^{-s\tau}d\tau\right)}_{G(s)}e^{st}.\tag{1.4}
$$

输出是同一个指数乘以复数 $G(s)$。这个特征值就是**传递函数**，也就是冲激响应的 Laplace 变换。一般地定义 $F(s)=\int_{0^-}^\infty f(t)e^{-st}dt$，需要用到四条性质：

- 微分：分部积分得 $\mathcal L\{\dot f\}=sF(s)-f(0^-)$。微分变成乘以 $s$。
- 卷积：交换积分次序得 $\mathcal L\{g*u\}=G(s)U(s)$。
- 延迟：$\mathcal L\{f(t-\tau)\}=e^{-s\tau}F(s)$。
- 终值定理：若 $sF(s)$ 的极点全在左半开平面，则 $\lim_{t\to\infty}f(t)=\lim_{s\to0}sF(s)$。

终值定理的条件不能省。对 $f=\sin t$，$sF(s)=s/(s^2+1)\to0$，但 $f$ 没有极限。先确认稳定，再用终值定理。

对 (1.1) 取零初值变换并消去电流，得到

$$
\Omega(s)=\frac{K_t}{(Ls+R)(Js+B)+K_tK_e}\,V(s)-\frac{Ls+R}{(Ls+R)(Js+B)+K_tK_e}\,T_L(s).\tag{1.5}
$$

两个传递函数的分母相同。分母由系统本身决定，与从哪里注入信号无关。

### 1.5 极点就是模态

有理传递函数 $G(s)=N(s)/D(s)$ 的分母根称为极点，分子根称为零点。设极点 $p_k$ 互异且 $G$ 严格真（分子次数低于分母），部分分式展开给出

$$
G(s)=\sum_k\frac{r_k}{s-p_k}\quad\Longrightarrow\quad g(t)=\sum_k r_k\,e^{p_k t}.\tag{1.6}
$$

每个极点对应一个指数模态。实部决定衰减或增长的速度，虚部决定振荡频率。$m$ 重极点会出现 $t^{m-1}e^{pt}$ 项。零点不产生新的模态，只改变各个留数 $r_k$，也就是每个模态被激发多少。

:::box 定理 1.1（BIBO 稳定）
真有理函数 $G(s)$（已约去公因子）对应的系统，对任何有界输入都给出有界输出，当且仅当所有极点满足 $\mathrm{Re}\,p_k<0$。

**证明。** 充分性：此时 $|g(t)|$（除去可能的冲激项）被衰减指数控制，所以 $\int_0^\infty|g|\,dt=M<\infty$，由卷积得 $|y|\le M\sup|u|$。必要性：若有极点实部为正，取阶跃输入，输出含有增长指数。若有极点 $j\omega_0$ 在虚轴上，取 $u=\cos\omega_0t$（$\omega_0=0$ 时即阶跃），输出的 Laplace 变换在 $j\omega_0$ 处极点重数加一，于是出现随 $t$ 增长的项。$\square$
:::

“已约去公因子”这一条在实践中很重要。对象 $\frac{1}{s-1}$ 串联控制器 $\frac{s-1}{s+1}$，乘积看上去稳定，但不稳定模态 $e^t$ 仍在对象内部，任何微小扰动都会激发它。**右半平面的零极点不能靠相消去掉。**

### 1.6 两个时间常数

取 $B=0$，把 (1.5) 的分母除以 $LJ$，用电气时间常数 $\tau_e=L/R$ 和机电时间常数 $\tau_m=JR/(K_tK_e)$ 表示：

$$
s^2+\frac{1}{\tau_e}s+\frac{1}{\tau_e\tau_m}=0 .\tag{1.7}
$$

当 $\tau_m\gg\tau_e$ 时，两个根近似为 $-1/\tau_e$ 和 $-1/\tau_m$，电流的变化远快于转速。示例电机 $\tau_e=1.5\ \mathrm{ms}$，$\tau_m\approx22.2\ \mathrm{ms}$，精确极点是 $-48.5$ 和 $-618\ \mathrm{rad/s}$，近似值是 $-45$ 和 $-667$。这种时间尺度分离是第 10 章级联控制的基础。

:::fig motor 图 1.1　12 V 电压阶跃下的开环响应。减小转动惯量，两个时间常数靠近，极点会从实数变成共轭复数，转速出现超调。

### 练习

**1.1** 上述判别式何时为零？求极点变为复数的条件。

:::ans
(1.7) 的判别式 $\frac{1}{\tau_e^2}-\frac{4}{\tau_e\tau_m}<0$，即 $\tau_m<4\tau_e$。示例电机要让 $J<4\tau_e K_tK_e/R=5.4\times10^{-5}\ \mathrm{kg\,m^2}$。
:::

**1.2** 恒定负载 $T_L$ 使转速下降多少？（$B=0$，电压不变）

:::ans
对 (1.5) 第二项用终值定理：$\Delta\omega=-\frac{R}{K_tK_e}T_L$。系统稳定，所以定理可用。这就是开环电机“带载掉速”的斜率，它正比于电阻。
:::

## 2 时域响应

### 2.1 一阶系统

$G(s)=\frac{1}{\tau s+1}$ 的单位阶跃响应是 $y(t)=1-e^{-t/\tau}$。几个常用数字都来自这个式子：$t=\tau$ 时到达 $1-e^{-1}\approx63\%$；从 $10\%$ 到 $90\%$ 的上升时间是 $\tau\ln9\approx2.2\tau$；进入 $2\%$ 误差带需要 $\tau\ln50\approx3.9\tau$，习惯上记作 $4\tau$。

### 2.2 二阶系统

标准形式

$$
G(s)=\frac{\omega_n^2}{s^2+2\zeta\omega_n s+\omega_n^2},\qquad p_{1,2}=-\zeta\omega_n\pm j\,\omega_n\sqrt{1-\zeta^2}\quad(0<\zeta<1).\tag{2.1}
$$

记 $\sigma=\zeta\omega_n$，$\omega_d=\omega_n\sqrt{1-\zeta^2}$。极点到原点的距离是 $\sqrt{\sigma^2+\omega_d^2}=\omega_n$，它与负实轴夹角的余弦是 $\zeta$。所以在 $s$ 平面上，等 $\omega_n$ 线是圆，等 $\zeta$ 线是射线，等衰减率线是竖线。

单位阶跃响应由部分分式求出：

$$
y(t)=1-e^{-\sigma t}\left(\cos\omega_dt+\frac{\zeta}{\sqrt{1-\zeta^2}}\sin\omega_dt\right).\tag{2.2}
$$

**超调。** 阶跃响应的导数就是冲激响应 $\dot y=\frac{\omega_n}{\sqrt{1-\zeta^2}}e^{-\sigma t}\sin\omega_dt$，它的第一个正零点在 $t_p=\pi/\omega_d$。代回 (2.2)，此时 $\cos=-1,\ \sin=0$，于是

$$
M_p=e^{-\sigma\pi/\omega_d}=\exp\!\left(-\frac{\pi\zeta}{\sqrt{1-\zeta^2}}\right).\tag{2.3}
$$

超调量只与 $\zeta$ 有关。$\zeta=0.5$ 对应 $16.3\%$，$\zeta=0.707$ 对应 $4.3\%$。

**调节时间。** 包络 $e^{-\sigma t}$ 衰减到 $2\%$ 约需 $T_s\approx4/(\zeta\omega_n)$。

:::fig second 图 2.1　二阶系统。左图是 s 平面，可以直接点击或拖动极点；右图是对应的阶跃响应。沿射线移动只改变快慢，沿圆移动改变超调。

### 2.3 零点的作用

给 $G$ 乘上 $(1+T_zs)$ 并保持直流增益不变。因为乘以 $s$ 等于求导，新的阶跃响应是

$$
y_z(t)=y(t)+T_z\,\dot y(t).\tag{2.4}
$$

$T_z>0$（左半平面零点）在上升段叠加一个正量，响应更快、超调更大。$T_z<0$（右半平面零点）在开始时叠加负量，输出先朝反方向走。后者称为非最小相位零点，它带来的限制无法用任何控制器消除。

:::box 定理 2.1（右半平面实零点必有反向响应）
设稳定系统 $G$ 有实零点 $z>0$，$G(0)=1$，阶跃响应为 $y$。则 $y$ 必在某段时间取负值。若 $t\ge t_s$ 后 $y(t)\ge1-\varepsilon$（$0<\varepsilon<1$），则反向峰值 $M_u=-\min y$ 满足

$$
M_u\ \ge\ \frac{1-\varepsilon}{e^{z t_s}-1}.\tag{2.5}
$$

**证明。** $z$ 在 $Y(s)=G(s)/s$ 的收敛域内，所以 $\int_0^\infty y(t)e^{-zt}dt=G(z)/z=0$。权重 $e^{-zt}$ 恒正，而 $y$ 最终为正，因此它必须在某处为负。把积分在 $t_s$ 分开：后一段不小于 $(1-\varepsilon)e^{-zt_s}/z$，前一段不小于 $-M_u(1-e^{-zt_s})/z$。两段之和为零，整理即得。$\square$
:::

当 $zt_s$ 很小时，右边近似为 $(1-\varepsilon)/(zt_s)$：要求越快，反向幅度越大。第 12 章的平衡机器人就有这样的零点：要向前走，轮子必须先向后转。

:::fig zero 图 2.2　零点对二阶系统（ζ = 0.7，ωn = 1）阶跃响应的影响。把 Tz 拖到负值，观察反向响应。

### 2.4 主导极点

高阶系统的响应是各模态之和。若一对极点的实部绝对值比其他极点小 5 倍以上，其余模态会先衰减掉，系统可按这对极点近似。前提是附近没有零点：靠近极点的零点会使该模态的留数变小，这时慢极点可能几乎不出现在某个输出里，却仍会出现在另一个输出里。

### 练习

**2.1** 要求超调不大于 $10\%$，$2\%$ 调节时间不大于 $20\ \mathrm{ms}$，极点应落在哪个区域？

:::ans
由 (2.3) 解出 $\zeta\ge\frac{-\ln0.1}{\sqrt{\pi^2+\ln^20.1}}\approx0.591$，由 $4/\sigma\le0.02$ 得 $\sigma\ge200\ \mathrm{rad/s}$。区域是竖线 $\mathrm{Re}\,s=-200$ 左侧、与负实轴夹角小于 $\arccos0.591\approx53.8^\circ$ 的扇形。
:::

**2.2** 系统有零点 $z=5\ \mathrm{rad/s}$，要求 $0.2\ \mathrm{s}$ 内到达 $98\%$。反向峰值至少多大？

:::ans
$zt_s=1$，$M_u\ge0.98/(e-1)\approx0.57$。即便用理想控制器，也要先反向走目标值的 $57\%$。
:::

## 3 频率响应

### 3.1 正弦稳态

对稳定的 $G$ 输入 $u=\cos\omega t=\mathrm{Re}\,e^{j\omega t}$。瞬态模态衰减后，由 (1.4)

$$
y_{ss}(t)=\mathrm{Re}\{G(j\omega)e^{j\omega t}\}=|G(j\omega)|\cos\big(\omega t+\angle G(j\omega)\big).\tag{3.1}
$$

正弦进，同频正弦出，幅值乘 $|G|$，相位加 $\angle G$。频率响应可以直接用仪器测量，不需要先有模型，这是它在工程上长期被使用的原因。

### 3.2 Bode 图

Bode 图把 $20\log_{10}|G|$ 和 $\angle G$ 对 $\log\omega$ 作图。乘积取对数变成求和，所以可以逐个因子叠加：

| 因子 | 低频 | 高频 | 相位 |
|---|---|---|---|
| $1/s$ | $-20$ dB/dec | $-20$ dB/dec | $-90^\circ$ |
| $\dfrac{1}{1+s/a}$ | $0$ dB | $-20$ dB/dec | $0\to-90^\circ$，在 $a$ 处 $-45^\circ$ |
| $1+s/a$ | $0$ dB | $+20$ dB/dec | $0\to+90^\circ$ |
| $1-s/a$（右半平面零点） | $0$ dB | $+20$ dB/dec | $0\to-90^\circ$ |
| 标准二阶 (2.1) | $0$ dB | $-40$ dB/dec | $0\to-180^\circ$，在 $\omega_n$ 处 $-90^\circ$ |
| $e^{-s\tau}$ | $0$ dB | $0$ dB | $-\omega\tau$，无下界 |

二阶系统的谐振峰由 $|G|^{-2}=(1-x^2)^2+4\zeta^2x^2$（$x=\omega/\omega_n$）对 $x^2$ 求极小得到。当 $\zeta<1/\sqrt2$ 时

$$
\omega_r=\omega_n\sqrt{1-2\zeta^2},\qquad M_r=\frac{1}{2\zeta\sqrt{1-\zeta^2}}.\tag{3.2}
$$

:::fig bode 图 3.1　二阶环节加纯延迟的频率响应。移动探测频率，下方是该频率的输入和稳态输出。延迟不改变幅值，只增加相位滞后。

### 3.3 幅值与相位不独立

若 $G$ 在右半平面没有零点和极点，也没有延迟，且 $G(0)>0$，则称其为最小相位。此时相位由幅值曲线完全决定。令 $u=\ln(\omega/\omega_0)$，Bode 证明了

$$
\angle G(j\omega_0)=\frac1\pi\int_{-\infty}^{\infty}\frac{d\ln|G|}{du}\,\ln\coth\frac{|u|}{2}\,du .\tag{3.3}
$$

推导的思路是：$\ln G=\ln|G|+j\angle G$ 在右半平面解析，解析函数的实部和虚部在边界上互为 Hilbert 变换，再分部积分即得 (3.3)。权函数 $\ln\coth(|u|/2)$ 集中在 $\omega_0$ 附近，总积分为 $\pi^2/2$，所以

$$
\angle G(j\omega_0)\approx 90^\circ\times\big(\omega_0\ \text{附近的斜率}/20\ \mathrm{dB/dec}\big).\tag{3.4}
$$

它直接给出回路设计的基本规则：**开环幅值应以大约 $-20$ dB/dec 的斜率穿过 $0$ dB。** 斜率若为 $-40$，相位接近 $-180^\circ$，没有稳定裕度。想让增益从低频的很大迅速降到高频的很小，代价必然是相位。

### 练习

**3.1** $\frac{1-s}{1+s}$ 和 $1$ 的幅值处处相同。说明 (3.3) 为什么对前者不成立。

:::ans
前者在 $s=1$ 有右半平面零点，$\ln G$ 在该点有奇点，在右半平面不解析，推导的第一步就不成立。它的相位是 $-2\arctan\omega$，比最小相位的 $0$ 多出一段滞后。右半平面零点和延迟都是“只加滞后、不减幅值”的因子。
:::

## 4 反馈

### 4.1 四个传递函数

标准单位反馈回路包含控制器 $C$、对象 $G$、参考 $r$、作用于对象输入的扰动 $d$ 和测量噪声 $n$：

:::diagram loop

由 $u=C(r-y-n)$ 和 $y=G(u+d)$ 消元。定义开环 $L=GC$ 以及

$$
S=\frac{1}{1+L},\qquad T=\frac{L}{1+L},\qquad S+T=1,\tag{4.1}
$$

得到

$$
\begin{aligned}
y&=T\,r+GS\,d-T\,n,\\
u&=CS\,r-T\,d-CS\,n .
\end{aligned}\tag{4.2}
$$

整个回路由 $S,\ T,\ GS,\ CS$ 四个传递函数描述。只看 $r\to y$ 是不够的：四个都稳定，才称为**内稳定**。1.5 节的例子 $G=\frac1{s-1},\ C=\frac{s-1}{s+1}$ 有 $L=\frac{1}{s+1}$，$T=\frac{1}{s+2}$ 稳定，但 $GS=\frac{s+1}{(s-1)(s+2)}$ 不稳定。

### 4.2 反馈换来了什么

**对模型误差不敏感。** 对 $T=\frac{GC}{1+GC}$ 求对数导数：

$$
\frac{dT/T}{dG/G}=\frac{1}{1+GC}=S .\tag{4.3}
$$

若 $|L|=100$，对象增益变化 $10\%$，闭环只变化约 $0.1\%$。用不精确的大增益换取精确的小增益，这正是 Black 在 1927 年发明负反馈放大器的动机。

**抑制扰动。** 没有反馈时扰动响应为 $G d$，有反馈时为 $GS d$，$|S|$ 是反馈带来的衰减倍数。

**代价。** $S+T=1$ 说明不能在同一频率上既抑制扰动（$S$ 小）又抑制测量噪声（$T$ 小）。解决办法是按频率分工：低频 $|L|\gg1$，此时 $S\approx1/L$；高频 $|L|\ll1$，此时 $T\approx L$。中间的穿越区决定稳定性。这种设计方法叫**回路成形**。

### 4.3 稳态误差与积分

设 $L(s)$ 在原点有 $\ell$ 个极点，称为 $\ell$ 型系统。在闭环稳定的前提下，对 $e=Sr$ 用终值定理：

| 型 | 阶跃 $1/s$ | 斜坡 $1/s^2$ | 抛物线 $1/s^3$ |
|---|---|---|---|
| 0 | $\dfrac{1}{1+L(0)}$ | $\infty$ | $\infty$ |
| 1 | $0$ | $\dfrac{1}{\lim sL}$ | $\infty$ |
| 2 | $0$ | $0$ | $\dfrac{1}{\lim s^2L}$ |

:::box 定理 4.1（内模原理，单变量形式）
设参考 $R(s)=N_r(s)/\Lambda(s)$，$\Lambda$ 的根都在闭右半平面。闭环内稳定，且 $L=GC$ 的分母含有因子 $\Lambda(s)$，则 $e(t)\to0$。

**证明。** 设 $L=\frac{N}{\Lambda D'}$，则 $S=\frac{\Lambda D'}{\Lambda D'+N}$，$E=SR=\frac{D'N_r}{\Lambda D'+N}$。$\Lambda$ 被约去，剩下的分母是闭环特征多项式，根都在左半平面，所以 $e\to0$。$\square$
:::

要消除哪种信号造成的误差，回路里就要有能产生这种信号的模型。常值对应积分器，正弦对应谐振环节。

**积分必须放在扰动进入点之前。** 对电机转速，$G=\frac{1}{Js}$ 本身有积分，比例控制 $C=K_p$ 对阶跃参考没有稳态误差。但负载转矩从 $G$ 的输入端进入，$GS\big|_{s=0}=1/C(0)=1/K_p\ne0$，仍会掉速。只有控制器自己含积分，才能消除恒定负载引起的误差。

:::fig feedback 图 4.1　对象 1/(s+1) 的 PI 控制。t = 0 加参考阶跃，t = 6 在对象输入端加 −1 的恒定扰动。先令 Ki = 0，再逐渐加大。

### 练习

**4.1** 证明任一频率上 $|S|$ 和 $|T|$ 不能同时小于 $1/2$。

:::ans
$1=|S+T|\le|S|+|T|$，若都小于 $1/2$，右边小于 $1$，矛盾。
:::

**4.2** 云台要跟踪 $10\ \mathrm{Hz}$ 的正弦轨迹并且没有稳态误差，控制器应包含什么？

:::ans
$\Lambda(s)=s^2+(20\pi)^2$，所以控制器要含谐振项 $\frac{1}{s^2+(20\pi)^2}$。它在 $10\ \mathrm{Hz}$ 处增益无穷大，使 $S(j20\pi)=0$。
:::

## 5 稳定性

### 5.1 特征方程与 Routh 判据

闭环极点是 $1+L(s)=0$ 的根。Routh 判据不求根就能判断它们是否都在左半平面。最常用的是三阶情形：

:::box 命题 5.1
$a_3s^3+a_2s^2+a_1s+a_0$（$a_3>0$）的根全在左半开平面，当且仅当 $a_2,a_1,a_0>0$ 且 $a_2a_1>a_3a_0$。

**证明。** 必要性：稳定的实系数多项式是 $(s+\alpha)$ 和 $(s^2+\beta s+\gamma)$ 型因子之积，$\alpha,\beta,\gamma>0$，所以系数全正。首一化后展开 $(s+\alpha)(s^2+\beta s+\gamma)$，有 $a_2a_1-a_0=\beta(\alpha^2+\alpha\beta+\gamma)>0$。充分性：系数为正时不存在非负实根，因此至少有一个负实根，于是首一多项式总可写成 $(s+\alpha)(s^2+\beta s+\gamma)$，$\alpha>0$，且 $\gamma=a_0/\alpha>0$。同一恒等式的括号 $\alpha^2+\alpha\beta+\gamma$ 正是 $a_1+\alpha^2>0$，所以 $a_2a_1>a_0$ 推出 $\beta>0$。$\square$
:::

### 5.2 Nyquist 判据

Routh 需要多项式，处理不了延迟，也不给出离不稳定还有多远。Nyquist 判据从开环频率响应判断闭环稳定，两个问题都能解决。它的基础是辐角原理。

:::box 引理 5.2（辐角原理）
设 $F$ 在闭曲线 $\Gamma$ 内除有限个极点外解析，在 $\Gamma$ 上既无零点也无极点。$s$ 沿 $\Gamma$ 顺时针走一圈时，$F(s)$ 顺时针绕原点的圈数为 $N=Z-P$，$Z$ 和 $P$ 是 $\Gamma$ 内零点和极点的个数（计重数）。

**证明。** 在 $m$ 阶零点附近 $F=(s-z)^mh(s)$，$\frac{F'}{F}=\frac{m}{s-z}+\frac{h'}{h}$，留数为 $m$；在 $m$ 阶极点处留数为 $-m$。由留数定理 $\frac{1}{2\pi j}\oint\frac{F'}{F}ds=Z-P$（逆时针）。左边等于 $\frac{1}{2\pi j}\oint d\ln F$，沿闭曲线 $\ln|F|$ 回到原值，只剩辐角变化除以 $2\pi$，即绕原点的圈数。$\Gamma$ 与像曲线同时反向，结论不变。$\square$
:::

取 $F=1+L$，$\Gamma$ 为沿虚轴向上、再由右侧无穷大半圆返回的围线，它包围整个右半平面。若 $L$ 在虚轴上有极点，用小半圆从右侧绕开。$F$ 的零点是闭环极点，$F$ 的极点是开环极点。$F$ 绕原点等价于 $L$ 绕 $-1$，于是

$$
\boxed{\,Z=N+P\,}\tag{5.1}
$$

$P$ 是开环右半平面极点数，$N$ 是 $L(j\omega)$（$\omega$ 从 $-\infty$ 到 $\infty$）顺时针包围 $-1$ 的圈数，$Z$ 是闭环右半平面极点数。稳定要求 $Z=0$。

- 开环稳定时，曲线不能包围 $-1$。
- 开环有一个不稳定极点（例如倒立摆）时，曲线**必须**逆时针包围 $-1$ 恰好一圈。增益太小反而不稳定。

### 5.3 稳定裕度

曲线离 $-1$ 有多近，衡量离不稳定有多远。

- 增益裕度：相位为 $-180^\circ$ 的频率 $\omega_\pi$ 处，$\mathrm{GM}=1/|L(j\omega_\pi)|$。
- 相位裕度：$|L(j\omega_c)|=1$ 的频率 $\omega_c$ 处，$\mathrm{PM}=180^\circ+\angle L(j\omega_c)$。
- 延迟裕度：延迟 $\tau$ 在 $\omega_c$ 处带来 $\omega_c\tau$ 的滞后，所以 $\tau_{\max}=\mathrm{PM}/\omega_c$（PM 用弧度；只有一个穿越频率时）。带宽越高，能容忍的延迟越小。
- 灵敏度峰值：$M_s=\max_\omega|S(j\omega)|=1/\min_\omega|1+L(j\omega)|$，正是曲线到 $-1$ 最短距离的倒数。

$M_s$ 比另外两个更可靠，因为它能推出它们：

$$
\mathrm{GM}\ge\frac{M_s}{M_s-1},\qquad \mathrm{PM}\ge2\arcsin\frac{1}{2M_s}.\tag{5.2}
$$

证明：在 $\omega_\pi$ 处 $L=-1/\mathrm{GM}$，距离 $1-1/\mathrm{GM}\ge1/M_s$；在 $\omega_c$ 处 $L=-e^{j\mathrm{PM}}$，距离 $|1-e^{j\mathrm{PM}}|=2\sin(\mathrm{PM}/2)\ge1/M_s$。反过来不成立，GM 和 PM 都很好的系统，曲线仍可能在两个频率之间靠近 $-1$。Poley 的讲义把 $M_s<2$ 作为常用目标，它保证 $\mathrm{GM}\ge2$、$\mathrm{PM}\ge29^\circ$。

:::fig nyquist 图 5.1　L(s) = K e^(−sτ) / [s(s+1)(0.2s+1)]。左图为 Nyquist 曲线的正频率部分，虚线圆是单位圆，另一圆以 −1 为圆心、半径 1/Ms，与曲线相切。右图为闭环阶跃响应。

### 5.4 相位裕度与阻尼比

取 $L=\frac{\omega_n^2}{s(s+2\zeta\omega_n)}$，闭环恰为标准二阶系统。令 $|L|=1$ 解得 $\omega_c=\omega_n\sqrt{\sqrt{1+4\zeta^4}-2\zeta^2}$，于是

$$
\mathrm{PM}=\arctan\frac{2\zeta}{\sqrt{\sqrt{1+4\zeta^4}-2\zeta^2}}\approx100^\circ\,\zeta\quad(\zeta\lesssim0.6).\tag{5.3}
$$

频域的 PM 与时域的超调由此对应起来：$\mathrm{PM}=50^\circ$ 大致对应 $\zeta\approx0.5$。

### 练习

**5.1** 对图 5.1 的系统（$\tau=0$），求使闭环稳定的 $K$ 范围，再求 $K=2$ 时的增益裕度。

:::ans
特征多项式 $0.2s^3+1.2s^2+s+K$。由命题 5.1，$1.2\times1>0.2K$，所以 $0<K<6$。$K=2$ 时增益裕度是 $6/2=3$，约 $9.5$ dB。
:::

**5.2** $L=\frac{k}{s-1}$，分别用闭环极点和 Nyquist 判据说明稳定条件。

:::ans
闭环极点 $s=1-k$，要求 $k>1$。Nyquist 曲线是以 $(-k/2,0)$ 为圆心、过原点的圆，$P=1$，$L(0)=-k$。$k>1$ 时圆逆时针包围 $-1$ 一次，$N=-1$，$Z=0$。$k<1$ 时不包围，$Z=1$。
:::

## 6 根轨迹

### 6.1 定义与两个条件

令 $L(s)=K\frac{N(s)}{D(s)}$，$N,D$ 首一。根轨迹是 $K$ 从 $0$ 到 $\infty$ 时方程 $D(s)+KN(s)=0$ 的根的运动路径。$K>0$ 时，$s$ 在轨迹上等价于 $\frac{N(s)}{D(s)}=-\frac1K$，拆成

$$
\sum_i\angle(s-z_i)-\sum_k\angle(s-p_k)=(2q+1)\pi,\qquad K=\frac{\prod_k|s-p_k|}{\prod_i|s-z_i|}.\tag{6.1}
$$

相角条件决定轨迹的形状，幅值条件给出每一点对应的增益。

### 6.2 作图规则及其来源

设有 $n$ 个极点、$m$ 个零点。

1. **起点和终点。** $K\to0$ 时方程趋于 $D=0$，从开环极点出发。$K\to\infty$ 时 $N+D/K=0$，$m$ 支到达零点，其余 $n-m$ 支趋于无穷。
2. **实轴部分。** 实轴上一点，右侧每个实零极点贡献 $\pi$，左侧贡献 $0$，共轭对贡献抵消。所以右侧实零极点总数为奇数的区段在轨迹上。
3. **渐近线。** $|s|$ 很大时，长除法给出 $D/N$ 的前两项，把它与 $(s-\sigma_a)^{n-m}$ 比较系数：
$$
\frac{D}{N}=s^{n-m}-\Big(\sum p_k-\sum z_i\Big)s^{n-m-1}+\cdots,
$$
$$
\sigma_a=\frac{\sum p_k-\sum z_i}{n-m},\qquad \theta_q=\frac{(2q+1)\pi}{n-m}.\tag{6.2}
$$
4. **分离点。** 两支相遇处有重根，$D+KN=0$ 与 $D'+KN'=0$ 同时成立，消去 $K$ 得 $D'N-DN'=0$，等价于 $dK/ds=0$。
5. **穿越虚轴。** 用 Routh 判据或代入 $s=j\omega$。

规则 3 有一个直接推论：$n-m\ge3$ 时总有渐近线进入右半平面，**增益足够大时闭环必定不稳定**。规则 1 也有推论：若有右半平面零点，大增益会把一个闭环极点拉过去。这两条说明为什么不能无限加大增益。

:::fig rlocus 图 6.1　根轨迹。× 是开环极点，○ 是开环零点，实心点是当前增益下的闭环极点。

### 6.3 用零点改变轨迹

$\frac{K}{s^2}$（纯惯量的位置控制）的轨迹在虚轴上，比例控制永远得到等幅振荡。加入零点 $K\frac{s+z}{s^2}$ 后，$n-m=1$，轨迹被拉向左边，变为以 $-z$ 为圆心、$z$ 为半径的圆加上实轴。这就是微分作用（PD）提供阻尼的几何解释。

### 练习

**6.1** 对 $\frac{K}{s(s+1)(s+5)}$ 求渐近线、分离点和临界增益。

:::ans
$\sigma_a=-6/3=-2$，角度 $\pm60^\circ,180^\circ$。$K=-(s^3+6s^2+5s)$，$dK/ds=0$ 给出 $3s^2+12s+5=0$，$s=-0.473$ 或 $-3.53$，后者不在轨迹上。Routh：$6\times5>K$，临界增益 $30$，穿越频率 $\sqrt5\approx2.24\ \mathrm{rad/s}$。
:::

**6.2** 证明 $K\frac{s+z}{s^2}$ 的复数部分是圆。

:::ans
特征方程 $s^2+Ks+Kz=0$，设根 $x\pm jy$，则 $K=-2x$，$x^2+y^2=Kz=-2xz$，即 $(x+z)^2+y^2=z^2$。
:::

## 7 性能极限

前面几章讲怎样设计，这一章讲哪些事任何线性控制器都做不到。拿到一个对象，应该先算极限，再决定要不要换传感器、执行器或机械结构。

### 7.1 Bode 灵敏度积分

:::box 定理 7.1
设闭环稳定，$L$ 的相对阶（分母次数减分子次数）至少为 $2$，$p_k$ 是 $L$ 在右半开平面的极点。则

$$
\int_0^\infty\ln|S(j\omega)|\,d\omega=\pi\sum_k\mathrm{Re}\,p_k .\tag{7.1}
$$

**证明。** $S=1/(1+L)$ 在右半平面解析，零点恰是 $p_k$。令 $\tilde S=S\prod_k\frac{s+\bar p_k}{s-p_k}$，它在右半平面既解析又无零点，所以 $\ln\tilde S$ 解析，且在虚轴上 $|\tilde S|=|S|$。沿虚轴向上、再沿半径 $\rho$ 的右半圆顺时针返回，$\ln\tilde S$ 的积分为零。在大圆弧上 $\ln S\approx-L=O(\rho^{-2})$，乘以弧长后趋于零；而 $\sum_k\ln\frac{s+\bar p_k}{s-p_k}\approx\frac{c}{s}$，$c=2\sum\mathrm{Re}\,p_k$，沿圆弧从 $\pi/2$ 到 $-\pi/2$ 积分得 $-j\pi c$。所以 $j\int_{-\infty}^\infty\ln\tilde S(j\omega)d\omega=j\pi c$。取实部，并利用 $\ln|S|$ 是偶函数，即得结论。虚轴上的开环极点只产生可积的对数奇点，不影响结果。$\square$
:::

对开环稳定的对象，右边为零：$|S|<1$（扰动被抑制）的面积必须等于 $|S|>1$（扰动被放大）的面积。压低一处，另一处就升高，常称为**水床效应**。对象不稳定时右边为正，放大的面积更大，这是稳定它必须付的代价。

理论上可以把放大的部分摊在很宽的频带上。实际回路的可用带宽有限，因为高频处有未建模动态和延迟，面积只能挤在有限区间里，峰值因此升高。

:::fig waterbed 图 7.1　线性频率轴上的 ln|S|。蓝色面积是抑制，橙色面积是放大。勾选不稳定对象后，净面积由 0 变为 π·p（p = 1）。

### 7.2 右半平面零极点的插值约束

设对象有右半平面零点 $z$ 和极点 $p$，$z\neq p$。内稳定不允许相消，所以 $L(z)=0$，$L(p)=\infty$，因此无论用什么控制器都有

$$
S(z)=1,\quad T(z)=0;\qquad S(p)=0,\quad T(p)=1.\tag{7.2}
$$

$S$ 和 $T$ 在右半平面解析，由最大模原理，右半平面内任一点的模不超过虚轴上的最大值。应用到加权函数 $W_sS$，得 $\max_\omega|W_s(j\omega)S(j\omega)|\ge|W_s(z)|$。如果指标要求的 $W_s$ 使 $|W_s(z)|>1$，该指标就不可实现。

带延迟的不稳定对象有一个特别简洁的结论。$T=e^{-s\tau}T_0$，由 $T(p)=1$ 得 $T_0(p)=e^{p\tau}$，$|T_0(j\omega)|=|T(j\omega)|$，于是

$$
M_t=\max_\omega|T(j\omega)|\ \ge\ e^{p\tau}.\tag{7.3}
$$

$p\tau$ 是一个无量纲的难度指标。$p\tau=0.1$ 时几乎没有影响，$p\tau=1$ 时谐振峰至少 $2.7$，实际上已经无法可靠工作。

### 7.3 穿越频率的上下限

把 $L$ 写成最小相位部分乘以全通因子。全通因子不改变幅值，只增加滞后：

| 因素 | 全通因子 | 在 $\omega_c$ 处的滞后 | 若只允许 $60^\circ$ |
|---|---|---|---|
| 零点 $z>0$ | $\frac{z-s}{z+s}$ | $2\arctan(\omega_c/z)$ | $\omega_c<0.58\,z$ |
| 延迟 $\tau$ | $e^{-s\tau}$ | $\omega_c\tau$ | $\omega_c<1.05/\tau$ |
| 极点 $p>0$ | $\frac{s+p}{s-p}$ | $2\arctan(p/\omega_c)$ | $\omega_c>1.73\,p$ |

$60^\circ$ 的由来：最小相位部分以 $-20$ dB/dec 穿越时约有 $-90^\circ$，保留 $30^\circ$ 相位裕度，剩下 $60^\circ$ 可用。零点和延迟限制带宽的上限，不稳定极点规定带宽的下限。上下限冲突时，应该改硬件，继续调参没有用。

### 练习

**7.1** 摆的不稳定极点 $p=10\ \mathrm{rad/s}$，总延迟 $10\ \mathrm{ms}$。在 $\omega_c=30\ \mathrm{rad/s}$ 处，延迟和不稳定极点共带来多少滞后？

:::ans
$2\arctan(10/30)=36.9^\circ$，$30\times0.01=0.3\ \mathrm{rad}=17.2^\circ$，合计 $54.1^\circ$，小于 $60^\circ$，可行。$p\tau=0.1$，由 (7.3) $M_t\ge1.105$，不构成障碍。
:::

## 8 校正与 PID

### 8.1 超前与滞后

**超前校正**在穿越频率附近补充相位：

$$
C(s)=\frac{1+s/z}{1+s/(\alpha z)},\quad\alpha>1 .\tag{8.1}
$$

相位 $\phi=\arctan\frac{\omega}{z}-\arctan\frac{\omega}{\alpha z}$ 对 $\omega$ 求导，在 $\omega_m=z\sqrt\alpha$ 处取最大值

$$
\sin\phi_m=\frac{\alpha-1}{\alpha+1},\tag{8.2}
$$

此处增益为 $\sqrt\alpha$。要 $\phi_m=45^\circ$ 需 $\alpha=5.83$；要 $60^\circ$ 需 $\alpha=13.9$，高频噪声也放大 $13.9$ 倍。单级通常不超过 $60^\circ$。

**滞后校正**（$\alpha<1$ 的同一形式再乘增益）提高低频增益而不改变穿越区，前提是把它放在远低于 $\omega_c$ 的频段。PI 是滞后的极限情形，它把低频增益提到无穷大。

### 8.2 PID 的两种写法

$$
\begin{aligned}
\text{parallel:}\quad &C(s)=K_p+\frac{K_i}{s}+K_ds,\\
\text{series:}\quad &C(s)=K_a\Big(1+\frac{K_b}{s}\Big)(1+T_ds).
\end{aligned}\tag{8.3}
$$

展开比较：$K_p=K_a(1+K_bT_d)$，$K_i=K_aK_b$，$K_d=K_aT_d$。PI 情形就是 $K_p=K_a$，$K_i=K_aK_b$。串联形式的参数有直接的频域含义：$K_a$ 上下平移整条幅频曲线，$K_b$ 就是零点的位置（单位 $\mathrm{rad/s}$）。所以 TI 的电机调参文章和第 10 章都用串联形式。

三项各自的作用：

- P 决定穿越频率。
- I 消除稳态误差，在 $\omega_c$ 处付出 $\arctan(K_b/\omega_c)$ 的相位滞后。$K_b=\omega_c/10$ 时只有 $5.7^\circ$。
- D 提供相位超前，也放大高频噪声。

实际的微分必须加滤波，$\frac{K_ds}{1+s/\omega_f}$，否则高频增益无界。微分通常作用在测量值上而不是误差上，避免参考阶跃产生冲击。TI 的 Digital Control Library 中的 PID 就是这样做的。

### 8.3 用模型直接算 PI

对一阶对象 $G=\frac{K}{Ts+1}$，令 PI 的零点抵消对象极点：

$$
C(s)=\frac{T}{K\lambda}\Big(1+\frac{1}{Ts}\Big)\ \Longrightarrow\ L=\frac{1}{\lambda s},\quad T_{cl}=\frac{1}{\lambda s+1}.\tag{8.4}
$$

只剩一个参数 $\lambda$，即期望的闭环时间常数。被抵消的极点在左半平面，所以允许相消，但它没有消失。扰动响应

$$
GS=\frac{K}{Ts+1}\cdot\frac{\lambda s}{\lambda s+1}\tag{8.5}
$$

仍含慢模态 $e^{-t/T}$。参考跟踪很快，扰动恢复却按开环的速度进行。$T$ 很大时应放弃相消，把 $K_b$ 取得更大。

### 8.4 一个可用的调参顺序

1. 由传感器带宽、采样延迟、右半平面零极点估计 $\omega_c$ 的可用范围（第 7 章）。
2. 选 $K_p$ 使 $|L(j\omega_c)|=1$。
3. 相位不够就加 D，零点大约放在 $\omega_c/3$，滤波极点放在 $\omega_c$ 的数倍以上。
4. 加 I，$K_b\le\omega_c/5$ 到 $\omega_c/10$。
5. 检查 $M_s<2$，再检查 $u$ 是否饱和。

:::fig pid 图 8.1　对象 1/[(s+1)(0.2s+1)(0.05s+1)] 的 PID 控制，微分作用在测量值上并经过滤波。t = 5 在对象输入端加 −1 的恒定扰动。

### 8.5 执行器饱和与积分饱和

执行器都有上限。饱和期间回路实际上是断开的：$u$ 再大，输出也不变。若积分器继续累积误差，等误差变号后，它需要很长时间才能退回来，表现为巨大的超调。常见处理有两种：

- **钳位**（条件积分）：输出已饱和，且误差会使它更饱和时，停止积分。
- **反算**：$\dot I=K_ie+\frac{1}{T_t}(u_{\mathrm{sat}}-u)$，饱和时积分器以时间常数 $T_t$ 自动退回边界。

:::fig windup 图 8.2　积分饱和。对象 1/(s+0.2)，PI 控制，执行器限幅 ±umax。比较三种处理方式。

### 练习

**8.1** $L_0=\frac{1}{s^2}$，设计超前校正使 $\omega_c=10\ \mathrm{rad/s}$，$\mathrm{PM}=45^\circ$。

:::ans
$\frac1{s^2}$ 相位恒为 $-180^\circ$，需要 $\phi_m=45^\circ$，$\alpha=5.83$。$z=\omega_c/\sqrt\alpha=4.14$，极点 $\alpha z=24.1$。增益由 $K\sqrt\alpha/\omega_c^2=1$ 得 $K=41.4$。$C=41.4\,\frac{1+s/4.14}{1+s/24.1}$。
:::

## 9 数字实现

### 9.1 采样与混叠

以周期 $T$ 采样得到 $x(kT)$。把采样信号写成冲激串 $x^*(t)=\sum_kx(kT)\delta(t-kT)$，利用冲激串的 Fourier 级数，

$$
X^*(j\omega)=\frac1T\sum_{k=-\infty}^{\infty}X\big(j(\omega-k\omega_s)\big),\qquad\omega_s=\frac{2\pi}{T}.\tag{9.1}
$$

频谱以 $\omega_s$ 为周期重复。高于 $\omega_s/2$ 的成分会折叠到低频，与真实低频信号无法区分。**混叠必须在采样之前用模拟滤波器或同步采样解决，采样后的任何算法都不能恢复。** 电机驱动把电流采样对准 PWM 周期的中点，就是让开关纹波恰好在过平均值的时刻被采到。

:::fig alias 图 9.1　采样频率固定为 10 Hz。灰线是真实信号，圆点是采样值，蓝线是能解释这些采样值的最低频率正弦。

### 9.2 z 变换

延迟一个采样周期在 $s$ 域是 $e^{-sT}$。定义 $z=e^{sT}$，则 $z^{-1}$ 就是单位延迟，$X(z)=\sum_kx(kT)z^{-k}$。差分方程与 $z$ 传递函数一一对应：

$$
\frac{U(z)}{E(z)}=\frac{b_0+b_1z^{-1}}{1+a_1z^{-1}}\iff u_k=b_0e_k+b_1e_{k-1}-a_1u_{k-1}.\tag{9.2}
$$

由 $|z|=e^{T\,\mathrm{Re}\,s}$，左半平面映射到单位圆内。离散系统稳定当且仅当极点都满足 $|z|<1$。

### 9.3 零阶保持与延迟

DAC 或 PWM 在一个周期内保持输出不变。保持器对单个采样的响应是宽 $T$ 的矩形脉冲，所以

$$
H_0(s)=\frac{1-e^{-sT}}{s},\qquad H_0(j\omega)=T\,\frac{\sin(\omega T/2)}{\omega T/2}\,e^{-j\omega T/2}.\tag{9.3}
$$

相位恰好等于 $T/2$ 的延迟。再加上“本周期采样、下周期才更新输出”的一拍计算延迟，总延迟为

$$
\tau_d\approx T+\frac T2=1.5\,T .\tag{9.4}
$$

在 $\omega_c$ 处损失 $1.5\,T\omega_c$ 弧度的相位。$10\ \mathrm{kHz}$ 控制频率、$1\ \mathrm{kHz}$ 穿越频率，损失 $54^\circ$。这是数字控制带宽的主要限制。

对象加保持器有精确的离散模型：$G(z)=(1-z^{-1})\mathcal Z\{G(s)/s\}$。例如 $\frac{K}{\tau s+1}$ 对应

$$
G(z)=\frac{K(1-a)}{z-a},\qquad a=e^{-T/\tau}.\tag{9.5}
$$

### 9.4 把连续控制器离散化

把 $s$ 换成 $z$ 的有理式，也就是选一种数值积分方法：

| 方法 | 替换 | 左半平面映射到 |
|---|---|---|
| 前向 Euler | $s\to\dfrac{z-1}{T}$ | 半平面 $\mathrm{Re}\,z<1$，可能不稳定 |
| 后向 Euler | $s\to\dfrac{z-1}{Tz}$ | 圆 $\lvert z-\tfrac12\rvert<\tfrac12$，总稳定 |
| Tustin（梯形） | $s\to\dfrac{2}{T}\dfrac{z-1}{z+1}$ | 恰为单位圆内部 |

Tustin 把 $z=e^{j\omega T}$ 映射到 $s=j\frac2T\tan\frac{\omega T}2$，稳定性准确，频率轴被压缩。若要在某频率 $\omega_0$ 处准确（例如陷波器），把 $\frac2T$ 换成 $\frac{\omega_0}{\tan(\omega_0T/2)}$，称为预畸变。

:::fig discrete 图 9.2　同一个连续设计（闭环 ζ = 0.5，ωn = 4）用 Tustin 离散化后的结果。增大采样周期，或加入一拍计算延迟，观察阻尼消失。

### 9.5 一个完整的 PI

```c
// 串联形式 PI，反算抗饱和。T 为采样周期。
typedef struct { float Ka, Kb, T, Kt, umin, umax, I; } PI;

float pi_step(PI *c, float ref, float meas, float ff) {
    float e = ref - meas;
    float u = c->Ka * e + c->I + ff;                  // ff 为前馈
    float us = u > c->umax ? c->umax : (u < c->umin ? c->umin : u);
    c->I += c->T * (c->Ka * c->Kb * e                 // 前向 Euler 积分
                    + c->Kt * (us - u));              // 饱和时退回，取 0 < T*Kt < 1
    return us;
}
```

积分器用前向 Euler 并不违反上面的警告：积分 $1/s$ 的极点映射到 $z=1$，没有额外的不稳定。需要小心的是用前向 Euler 离散快速滤波器，极点 $-a$ 映射到 $1-aT$，当 $aT>2$ 时发散。

### 9.6 量化

编码器每转 $N$ 个计数，用周期 $T_v$ 内的计数差算速度，分辨率是

$$
\Delta\omega=\frac{2\pi}{N\,T_v}.\tag{9.6}
$$

$N=4096$，$T_v=1\ \mathrm{ms}$ 时为 $1.53\ \mathrm{rad/s}$（约 $15$ rpm）；若以 $10\ \mathrm{kHz}$ 差分，就变成 $15.3\ \mathrm{rad/s}$。提高采样率反而使速度更粗糙。常用办法是在较低频率计算速度、滤波，或使用 11.6 节的锁相环观测器，代价都是相位滞后。

### 练习

**9.1** 用前向 Euler 离散 $\frac{1}{0.001s+1}$，$T$ 最大多少仍稳定？

:::ans
极点 $z=1-T/0.001$，要求 $|z|<1$，所以 $T<2\ \mathrm{ms}$。要不振荡（$z>0$）则需 $T<1\ \mathrm{ms}$。
:::

**9.2** $60\ \mathrm{Hz}$ 干扰以 $50\ \mathrm{Hz}$ 采样，在数据中表现为多少赫兹？

:::ans
$|60-50|=10\ \mathrm{Hz}$。
:::

## 10 电机的级联控制

### 10.1 结构

位置、速度、电流三个回路嵌套，内环快，外环慢：

:::diagram cascade

级联有三个理由。内环把下一级动态变成近似的单位增益，外环设计因此简化为低阶问题。扰动在进入点附近就被内环压掉。每个中间量都有自己的给定值，限流、限速只需对给定限幅。

### 10.2 电流环

对 (1.1) 的电路方程，把反电动势 $K_e\omega$ 看成缓变扰动，对象是 $\frac{I}{V}=\frac{1}{Ls+R}=\frac{1/R}{(L/R)s+1}$。直接用 (8.4)，取期望带宽 $\omega_{cc}$：

$$
K_a=L\,\omega_{cc},\qquad K_b=\frac RL,\qquad \frac{I}{I^*}=\frac{\omega_{cc}}{s+\omega_{cc}}.\tag{10.1}
$$

两个增益都由电机铭牌参数和一个带宽决定，不需要试凑。

带宽的上限来自 (9.4)。计入延迟后 $L(j\omega_{cc})$ 的相位是 $-90^\circ-1.5T\omega_{cc}$。要求 $\mathrm{PM}\ge60^\circ$，得

$$
\omega_{cc}\le\frac{\pi/6}{1.5\,T}\quad\Longleftrightarrow\quad f_{cc}\le\frac{f_s}{18}.\tag{10.2}
$$

所以 $10\ \mathrm{kHz}$ 的控制频率对应约 $550\ \mathrm{Hz}$ 的电流环。TI 的 InstaSPIN 实验指南建议取控制频率的 $1/20$，与此接近。

反电动势可以测得转速后用前馈 $\hat K_e\omega$ 补偿，反馈只需处理残差。

### 10.3 速度环：由阻尼因子确定两个增益

内环近似为 $\frac{1}{\tau s+1}$，$\tau=1/\omega_{cc}$（若有速度滤波，$\tau$ 应加上滤波时间常数）。机械部分是 $\frac{K}{s}$，$K=K_t/J$。速度 PI 用串联形式 $K_c(1+K_d/s)$，$K_d$ 在这里是零点位置（$\mathrm{rad/s}$），与微分增益无关。开环为

$$
L(s)=\frac{K\,K_c\,(s+K_d)}{s^2(\tau s+1)}.\tag{10.3}
$$

低频有双积分，相位为 $-180^\circ$；零点 $K_d$ 抬升相位；极点 $1/\tau$ 又把它拉回 $-180^\circ$。相位 $-180^\circ+\arctan\frac{\omega}{K_d}-\arctan\omega\tau$ 在两个转折频率的几何平均 $\omega=\sqrt{K_d/\tau}$ 处最大。把穿越频率放在这里，就得到给定频率间隔下最大的相位裕度。用 $\delta$ 表示间隔：令 $\omega_{cs}=\delta K_d$，$1/\tau=\delta\,\omega_{cs}$，则

$$
\boxed{\,K_d=\frac{1}{\delta^2\tau},\qquad K_c=\frac{1}{\delta K\tau},\qquad \omega_{cs}=\frac{1}{\delta\tau}\,}\tag{10.4}
$$

这是“对称最优”整定法的参数化形式。$K_c$ 由 $|L(j\omega_{cs})|=1$ 得到：$|j\omega_{cs}+K_d|=\omega_{cs}\sqrt{1+\delta^{-2}}$ 与 $|1+j\omega_{cs}\tau|=\sqrt{1+\delta^{-2}}$ 恰好约去，剩下 $KK_c/\omega_{cs}=1$。相位裕度为

$$
\mathrm{PM}=\arctan\delta-\arctan\frac1\delta .\tag{10.5}
$$

**闭环极点有闭式解。** 令 $x=\tau s$，特征方程 $\tau s^3+s^2+KK_cs+KK_cK_d=0$ 变为

$$
x^3+x^2+\frac{x}{\delta}+\frac{1}{\delta^3}=\Big(x+\frac1\delta\Big)\Big(x^2+\big(1-\tfrac1\delta\big)x+\frac{1}{\delta^2}\Big)=0.\tag{10.6}
$$

于是一个实极点在 $-\omega_{cs}$，另一对的自然频率也是 $\omega_{cs}$，阻尼比为

$$
\zeta=\frac{\delta-1}{2}.\tag{10.7}
$$

| $\delta$ | $\zeta$ | PM | $\omega_{cs}\tau$ | 说明 |
|---|---|---|---|---|
| $1$ | $0$ | $0^\circ$ | $1$ | 临界，等幅振荡 |
| $2$ | $0.5$ | $36.9^\circ$ | $0.5$ | 经典“对称最优” |
| $3$ | $1$ | $53.1^\circ$ | $0.333$ | 三重实极点 |
| $4$ | $1.5$ | $61.9^\circ$ | $0.25$ | 更稳，更慢 |

**超调从哪里来。** $\delta=3$ 时所有极点都是实数，参考阶跃仍有约 $25\%$ 的超调，原因是闭环保留了零点 $-K_d$（见 2.3 节）。在参考端加低通滤波 $\frac{K_d}{s+K_d}$ 正好抵消它，扰动响应不受影响。这种参考与反馈分开设计的结构叫**二自由度控制**。

### 10.4 数值例子

$f_s=10\ \mathrm{kHz}$，取 $f_{cc}=500\ \mathrm{Hz}$，$\delta=4$：

$$
\begin{aligned}
\omega_{cc}&=3142\ \mathrm{rad/s}, & K_a&=L\,\omega_{cc}=1.885\ \mathrm{V/A}, & K_b&=667\ \mathrm{rad/s},\\
K&=K_t/J=300, & K_c&=\tfrac{3142}{4\times300}=2.62\ \mathrm{A\,s/rad}, & K_d&=\tfrac{3142}{16}=196\ \mathrm{rad/s}.
\end{aligned}
$$

速度环带宽 $\omega_{cs}=785\ \mathrm{rad/s}$，即 $125\ \mathrm{Hz}$。$50\ \mathrm{rad/s}$ 的阶跃要求 $131\ \mathrm{A}$，远超驱动能力，所以大信号响应由电流限幅决定，抗饱和必不可少。线性设计只描述不饱和时的行为。

:::fig cascade 图 10.1　速度环加电流环的仿真，母线电压限幅 24 V。t = 0 速度阶跃 50 rad/s，t = 40 ms 加 0.3 N·m 负载。

### 10.5 位置环

速度环整定后，位置对象近似为 $\frac1s\cdot\frac{1}{s/\omega_{cs}+1}$，用比例控制即可：$K_{pos}\le\omega_{cs}/4$ 时闭环 $\zeta\ge1$，没有超调。跟踪轨迹时把轨迹速度作为前馈加到速度给定，否则斜坡输入会产生 $\dot\theta^*/K_{pos}$ 的跟随误差（1 型系统，见 4.3 节）。

### 练习

**10.1** 推导 $\delta=2$ 时的闭环极点。

:::ans
由 (10.6)，$x=-0.5$ 和 $x^2+0.5x+0.25=0$，$x=-0.25\pm j0.433$。即 $\omega_{cs}=0.5/\tau$，$\zeta=0.5$。
:::

**10.2** 速度信号加了 $1\ \mathrm{ms}$ 低通滤波，仍取 $f_{cc}=500\ \mathrm{Hz}$、$\delta=4$，速度环带宽变为多少？

:::ans
$\tau\approx0.318+1=1.318\ \mathrm{ms}$，$\omega_{cs}=1/(4\times1.318\times10^{-3})\approx190\ \mathrm{rad/s}$，约 $30\ \mathrm{Hz}$。速度测量往往才是速度环的瓶颈。
:::

## 11 磁场定向控制

### 11.1 目标

永磁同步电机的三相电流是交流。用 PI 直接跟踪交流给定会有稳态误差，因为 PI 的内模只含常值（定理 4.1）。FOC 换到随转子旋转的坐标系，让交流量变成常值，再套用第 10 章的全部结果。

### 11.2 Clarke 变换

三相绕组在空间相差 $120^\circ$，用复数表示合成矢量，

$$
\boldsymbol i_{\alpha\beta}=i_\alpha+ji_\beta=\frac23\big(i_a+e^{j2\pi/3}i_b+e^{j4\pi/3}i_c\big).\tag{11.1}
$$

代入 $i_a+i_b+i_c=0$，得到

$$
i_\alpha=i_a,\qquad i_\beta=\frac{i_b-i_c}{\sqrt3}=\frac{i_a+2i_b}{\sqrt3}.\tag{11.2}
$$

系数 $\frac23$ 使矢量长度等于相电流幅值（等幅值约定）。代价是功率要补系数：$P=v_ai_a+v_bi_b+v_ci_c=\frac32\mathrm{Re}(\boldsymbol v\,\overline{\boldsymbol i})$。三个电流之和为零，所以测两相就够了。

### 11.3 Park 变换

设 $\theta$ 是转子磁链的电角度，$\theta=p\,\theta_m$。转到转子坐标系就是乘以 $e^{-j\theta}$：

$$
\boldsymbol i_{dq}=\boldsymbol i_{\alpha\beta}e^{-j\theta}\iff
\begin{bmatrix}i_d\\i_q\end{bmatrix}=\begin{bmatrix}\cos\theta&\sin\theta\\-\sin\theta&\cos\theta\end{bmatrix}\begin{bmatrix}i_\alpha\\i_\beta\end{bmatrix}.\tag{11.3}
$$

$d$ 轴沿磁链方向，$q$ 轴超前 $90^\circ$。逆变换是转置，即乘以 $e^{j\theta}$。

:::fig foc 图 11.1　同一个电流矢量的三种表示。角度误差不为零时，控制器以为的 dq 轴与真实轴错开，实际转矩下降。

### 11.4 dq 模型

在静止坐标系，电压方程是 $\boldsymbol v=R\boldsymbol i+\frac{d\boldsymbol\psi}{dt}$。表贴式电机的磁链为 $\boldsymbol\psi=L\boldsymbol i+\lambda e^{j\theta}$。代入 $\boldsymbol\psi=\boldsymbol\psi_{dq}e^{j\theta}$ 并求导，乘积法则多出一项 $j\omega_e\boldsymbol\psi_{dq}$，这里 $\omega_e=\dot\theta$：

$$
\boldsymbol v_{dq}=R\,\boldsymbol i_{dq}+\frac{d\boldsymbol\psi_{dq}}{dt}+j\omega_e\boldsymbol\psi_{dq},\qquad \boldsymbol\psi_{dq}=L\,\boldsymbol i_{dq}+\lambda.\tag{11.4}
$$

分开实部和虚部。对凸极电机，两轴电感不同，同样的推导在 $dq$ 系中逐轴进行，得到一般形式：

$$
\begin{aligned}
v_d&=Ri_d+L_d\frac{di_d}{dt}-\omega_eL_qi_q,\\
v_q&=Ri_q+L_q\frac{di_q}{dt}+\omega_e(L_di_d+\lambda).
\end{aligned}\tag{11.5}
$$

每个轴都是一个 $RL$ 电路，加上转速引起的耦合项和反电动势。

**转矩。** 把 (11.5) 代入 $P=\frac32(v_di_d+v_qi_q)$。$R$ 项是铜耗，导数项是磁场储能的变化率，剩下的 $\frac32\omega_e\big[\lambda i_q+(L_d-L_q)i_di_q\big]$ 转为机械功率 $T_e\,\omega_m$，其中 $\omega_e=p\,\omega_m$，所以

$$
T_e=\frac32\,p\,\big[\lambda\,i_q+(L_d-L_q)\,i_d\,i_q\big].\tag{11.6}
$$

表贴式电机 $L_d=L_q$，$T_e=K_ti_q$，$K_t=\frac32p\lambda$。示例电机 $\frac32\times4\times0.01=0.06\ \mathrm{N\,m/A}$。此时 $i_d$ 不产生转矩，只增加铜耗，所以通常令 $i_d^*=0$。TI 的资料用总极数 $P$ 表示，写成 $\frac32\frac P2\lambda i_q$，两者相同。

注意等幅值约定下 $q$ 轴反电动势是 $\omega_e\lambda=p\lambda\,\omega_m$，系数为 $0.04$，与 $K_t=0.06$ 相差 $\frac32$，这正是功率系数造成的，与 1.1 节的 $K_e=K_t$ 并不矛盾。

### 11.5 控制器

两个轴各用一个 (10.1) 的 PI，再用前馈抵消耦合：

$$
\begin{aligned}
v_d&=\mathrm{PI}(i_d^*-i_d)-\omega_eL_qi_q,\\
v_q&=\mathrm{PI}(i_q^*-i_q)+\omega_e(L_di_d+\lambda).
\end{aligned}\tag{11.7}
$$

抵消后每轴只剩 $\frac{1}{Ls+R}$，第 10 章的电流环和速度环设计原样适用。一个控制周期按顺序是：采样两相电流，Clarke，读取角度，Park，两个 PI，逆 Park，PWM 调制。

:::diagram foc

**角度误差。** 控制器使用 $\hat\theta=\theta+\epsilon$ 时，实际 $i_q=i_q^*\cos\epsilon$（$i_d^*=0$），还产生 $d$ 轴电流 $-i_q^*\sin\epsilon$。误差 $10^\circ$ 只损失 $1.5\%$ 转矩；超过 $90^\circ$ 转矩反向，速度环变成正反馈而飞车。编码器零位标定和相序错误是第一次上电最常见的故障。

**母线电压。** 逆变器每相输出在 $[0,V_{dc}]$ 内。相电压直接用正弦调制，幅值最大 $V_{dc}/2$。但电机只感受线电压，三相同时加上同一个偏移不影响它。取偏移

$$
v_0=-\tfrac12\big(\max(v_a,v_b,v_c)+\min(v_a,v_b,v_c)\big),\tag{11.8}
$$

使波形居中。约束变为线电压幅值 $\sqrt3V\le V_{dc}$，即 $V\le V_{dc}/\sqrt3$，比前者大 $\frac{2}{\sqrt3}-1\approx15.5\%$。这与连续七段式空间矢量调制（SVPWM）得到的占空比相同。

:::fig svpwm 图 11.2　三相桥臂输出（以母线中点为零）。调制度 1 对应相电压幅值 Vdc/2，超过后正弦调制被削顶，零序注入可用到 1.155。

转速升高后，反电动势 $\omega_e\lambda$ 接近电压上限，电流环失去调节余量。令 $i_d<0$ 可抵消一部分磁链，称为**弱磁**，用电流换取更高转速。

### 11.6 没有编码器时的角度

由 (11.4) 在静止坐标系可算出反电动势 $\boldsymbol e=\boldsymbol v-R\boldsymbol i-L\frac{d\boldsymbol i}{dt}=j\omega_e\lambda e^{j\theta}$，它的方向给出 $\theta$。直接微分噪声太大，实际做法是用观测器，再用锁相环提取角度：

$$
\varepsilon\approx\theta-\hat\theta,\qquad \dot{\hat\theta}=\hat\omega+k_1\varepsilon,\quad\dot{\hat\omega}=k_2\varepsilon .\tag{11.9}
$$

误差的特征方程是 $s^2+k_1s+k_2$，按第 2 章选 $k_1=2\zeta\omega_n$，$k_2=\omega_n^2$。它对匀速转动没有稳态误差（2 型系统）。同一个锁相环用在编码器信号上，就是 9.6 节提到的速度观测器。

反电动势正比于转速，因此这类方法在零速和极低速失效，需要开环启动或高频注入。平衡机器人长期工作在零速附近，应当使用编码器。

### 11.7 上电调试顺序

TI 的 PMSM 应用报告把系统分成逐级验证的若干步，每一步只新增一个未验证的部分。按同样的思路：

1. 不接电机，用软件生成的角度检查逆 Park 和 PWM 波形。
2. 接电机，开环旋转，检查电流采样的符号、零偏和 Clarke 输出。
3. 闭合 $d,q$ 电流环，用 (10.1) 的增益，小电流阶跃。
4. 核对编码器方向和零位，确认正 $i_q$ 产生正转矩。
5. 闭合速度环，用 (10.4) 的增益，$\delta$ 从大到小。

### 练习

**11.1** 设 $i_a=I\cos\phi$，$i_b=I\cos(\phi-120^\circ)$，$i_c=I\cos(\phi+120^\circ)$，求 $\boldsymbol i_{\alpha\beta}$ 和 $\boldsymbol i_{dq}$。

:::ans
由 (11.2)，$i_\alpha=I\cos\phi$，$i_\beta=\frac{I}{\sqrt3}\cdot2\sin\phi\sin120^\circ=I\sin\phi$，所以 $\boldsymbol i_{\alpha\beta}=Ie^{j\phi}$，$\boldsymbol i_{dq}=Ie^{j(\phi-\theta)}$。若 $\phi=\theta+90^\circ$，则 $i_d=0,\ i_q=I$。
:::

**11.2** 母线 $24\ \mathrm{V}$，忽略电阻和电感压降，示例电机不弱磁的最高转速是多少？

:::ans
$p\lambda\omega_m\le24/\sqrt3=13.86\ \mathrm V$，$\omega_m\le346\ \mathrm{rad/s}\approx3300\ \mathrm{rpm}$。
:::

## 12 综合：动量轮平衡

### 12.1 模型

考虑绕一条棱平衡的立方体或摆，电机带动动量轮。$\theta$ 是偏离竖直的角度，$I_b$ 是机体（含轮子质量，但不含轮子自转惯量）绕支点的转动惯量，$I_w$ 是轮子自转惯量，$\tau$ 是电机作用于轮子的转矩，$\Omega$ 是轮子的绝对角速度。机体受反作用转矩：

$$
I_b\ddot\theta=mgl\,\theta-\tau,\qquad I_w\dot\Omega=\tau .\tag{12.1}
$$

令 $a=mgl/I_b$，$u=\tau/I_b$，$\rho=I_b/I_w$：

$$
\frac{\Theta(s)}{U(s)}=\frac{-1}{s^2-a},\qquad \frac{\Omega(s)}{U(s)}=\frac{\rho}{s}.\tag{12.2}
$$

不稳定极点 $p=\sqrt a$。质量集中在 $l=0.1\ \mathrm m$ 处时 $p=\sqrt{g/l}=9.9\ \mathrm{rad/s}$，倒下的时间常数约 $0.1\ \mathrm s$。

### 12.2 先算可行性

由 7.3 节，角度环需要 $\omega_c>1.73p\approx17\ \mathrm{rad/s}$，总延迟要满足 $p\tau_d\ll1$。$1\ \mathrm{kHz}$ 控制频率、IMU 滤波带来约 $5\ \mathrm{ms}$ 延迟时，$p\tau_d\approx0.05$，有余量。若用蓝牙在电脑上闭环，延迟 $50\ \mathrm{ms}$，$p\tau_d\approx0.5$，由 (7.3) $M_t\ge1.65$，已很勉强。

执行器限制同样可以先算。转矩上限 $\tau_{\max}$ 时，静止释放后能救回的最大角度满足 $mgl\,\theta<\tau_{\max}$。超过这个角度，任何算法都不行。

### 12.3 为什么只控制角度不够

取 $u=k_p\theta+k_d\dot\theta$，角度特征方程为 $s^2+k_ds+(k_p-a)=0$，$k_p>a,\ k_d>0$ 即稳定。但角度传感器总有零偏 $b$，控制器看到 $\theta+b$。稳态时 $a\theta=u=k_p(\theta+b)$，$\theta=-\frac{k_pb}{k_p-a}\neq0$，需要持续的转矩，轮速不断上升直到饱和，然后倒下。

由 (12.2) 消去 $u$：

$$
\frac{\Omega(s)}{\Theta(s)}=-\rho\,\frac{s^2-a}{s}.\tag{12.3}
$$

从角度到轮速有一个**右半平面零点** $s=+\sqrt a$，与不稳定极点的位置相同。想让轮子减速，必须先让机体朝某一侧倾斜，利用重力矩卸载角动量，于是轮速先向错误方向变化（定理 2.1）。由 7.3 节，轮速外环的带宽须低于约 $0.58\sqrt a$，而角度内环须高于 $1.73\sqrt a$。内快外慢在这里由对象的零极点决定，不只是经验。

两轮自平衡小车的方程多一些耦合项，但结构相同：轮子的位置和速度对倾角有右半平面零点，要向前加速，轮子先向后转。

### 12.4 三个增益

加入轮速反馈 $u=k_p\theta+k_d\dot\theta+k_w\Omega$，记 $w=k_w\rho$。代入 (12.2) 整理得

$$
s^3+(k_d-w)s^2+(k_p-a)s+a\,w=0.\tag{12.4}
$$

由命题 5.1，稳定条件是

$$
w>0,\qquad k_p>a,\qquad (k_d-w)(k_p-a)>a\,w .\tag{12.5}
$$

$w>0$ 表示轮子已经转得快时还要再推一把，直觉上是正反馈，这正是右半平面零点的结果。有零偏时，稳态变为 $\theta=0$，$u=0$，$\Omega=-k_pb/k_w$，轮速有界。

**极点配置。** 期望特征多项式 $(s+\omega_0)(s^2+2\zeta\omega_1s+\omega_1^2)$，逐项比较：

$$
w=\frac{\omega_0\omega_1^2}{a},\qquad k_p=a+\omega_1^2+2\zeta\omega_1\omega_0,\qquad k_d=w+\omega_0+2\zeta\omega_1.\tag{12.6}
$$

取 $a=98$，$\omega_1=15$，$\zeta=0.8$，$\omega_0=2$，得 $w=4.59$，$k_p=371$，$k_d=30.6$。

:::fig pendulum 图 12.1　动量轮平衡仿真，a = 98 s⁻²，初始倾角 3°，角加速度限幅 60 rad/s²。先令 w = 0 并加入零偏，观察轮速漂移；再增大延迟，观察失稳。

### 12.5 与强化学习的关系

强化学习会换掉设计控制器的方法，不会换掉本章的约束。右半平面零极点、延迟、力矩上限对学到的策略同样成立（对小信号线性行为而言，7.2 节的结论适用于任何稳定化的线性控制器）。因此经典分析在三处有直接用途：先判断硬件是否可行；用 (12.6) 这样的控制器作为基线，或在其上学习残差；在仿真中随机化延迟和参数时，知道哪个量最敏感。底层电流环通常仍保留 PI，策略输出转矩或电流给定。

(12.6) 的三个增益也可以由 LQR 求出，它把指标写成二次型并求最优状态反馈，是从本讲义通向最优控制和强化学习的下一步。

### 练习

**12.1** 验证 (12.4)。

:::ans
$u=(k_p+k_ds)\theta+k_w\rho\,u/s$，所以 $u\,(1-w/s)=(k_p+k_ds)\theta$。又 $u=-(s^2-a)\theta$。合并得 $(s^2-a)(s-w)+s(k_p+k_ds)=0$，展开即 (12.4)。
:::

**12.2** $w=0$ 时 (12.4) 有一个根在原点。它的物理含义是什么？

:::ans
轮速可以停在任意常值而机体仍然平衡，轮速这一模态既不衰减也不增长。任何恒定扰动都会让它线性漂移。
:::

## 附录 A　TI 资料与章节对照 {#附录a}

| TI 资料 | 作者 | 对应章节 |
|---|---|---|
| [Control Theory Seminar, Student Manual](https://e2e.ti.com/cfs-file/__key/communityserver-discussions-components-files/73/Control-Manual.pdf)（2013） | Richard Poley | 1 至 9 |
| [Control Theory Workshop, Student Manual](https://www.ti.com/ww/eu/techcampus/docs/Garching_Control_Presentation.pdf)（2011，含数字控制与实现） | Richard Poley | 1 至 9 |
| 讲座视频 [Part 1](https://www.ti.com/video/3881472918001)、[Part 2](https://www.ti.com/video/3881472919001)、[Part 4](https://www.ti.com/video/3881518815001) | TI | 1 至 9 |
| [PID Controller Tuning Guide](https://dev.ti.com/tirex/content/C2000Ware_5_03_00_00/libraries/control/DCL/c28/docs/PID%20Controller%20Tuning%20Guide.pdf) | Richard Poley | 8 |
| [C2000 Digital Controller Library User's Guide, SPRUI31](https://e2echina.ti.com/cfs-file/__key/communityserver-discussions-components-files/56/PID_5F00_C2000_5F00_-Digital-Controller-Library-Users-Guide_2800_sprui31_2900_.pdf)（2015） | TI | 8、9 |
| [Motor Control Compendium](https://www.logosfoundation.org/instrum_gwr/shak/TI_MotorControlCompendium_2010.pdf)（第三方镜像） | Dave Wilson | 9 至 11 |
| [Motor Control Training Series: Intro to FOC](https://e2echina.ti.com/cfs-file/__key/communityserver-discussions-components-files/56/IS_5F00_Workshop_5F00_1_5F002D005F00_Intro_5F00_to_5F00_FOC.pdf)（2013） | Dave Wilson | 11 |
| [Teaching Your PI Controller to Behave, Part I](https://www.ti.com/lit/pdf/ssztcg3)、[Part II](https://ti.com/document-viewer/lit/html/SSZTCG4)（2015） | Dave Wilson | 8、10 |
| [InstaSPIN Labs](https://e2e.ti.com/cfs-file/__key/communityserver-discussions-components-files/171/8715.instaspin_5F00_labs.pdf)（Lab 5a 电流环整定，Lab 5b 速度环整定） | TI | 10 |
| [Sensorless FOC of PMSM, SPRABQ3](https://ti.com/lit/SPRABQ3)（2013） | Bilal Akin, Manish Bhardwaj | 11 |
| [Sensored FOC of PMSM, SPRABZ0](https://ti.com/lit/pdf/sprabz0)（2016，2021 修订） | TI | 11 |

延伸教材：Åström 与 Murray 的 *Feedback Systems*，Franklin、Powell 与 Workman 的 *Digital Control of Dynamic Systems*。两本都在 Poley 讲义的推荐书目里。

## 附录 B　常用数字 {#附录b}

| 结论 | 条件 | 出处 |
|---|---|---|
| 调节时间 $\approx4/\sigma$ | 主导极点，$2\%$ | 2.2 |
| $\mathrm{PM}\approx100^\circ\zeta$ | 二阶，$\zeta\lesssim0.6$ | (5.3) |
| $M_s<2$ | 保证 GM $\ge2$，PM $\ge29^\circ$ | (5.2) |
| $\omega_c<0.58z$，$\omega_c<1.05/\tau$，$\omega_c>1.73p$ | 各自单独占用 $60^\circ$ | 7.3 |
| 数字延迟 $1.5T$ | 一拍计算加零阶保持 | (9.4) |
| $f_{cc}\le f_s/18$ | 电流环 PM $\ge60^\circ$ | (10.2) |
| $\zeta=(\delta-1)/2$ | 速度环，(10.4) 整定 | (10.7) |
| 相电压上限 $V_{dc}/\sqrt3$ | 零序注入或 SVPWM | 11.5 |
