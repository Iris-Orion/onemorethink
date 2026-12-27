# 电机控制讲义

从绕组方程到 FOC，再到平衡机器人的执行器

本讲义讲怎样让一台电机按指令输出转矩、转速和位置：电机模型、功率级与采样、电流环、速度环、磁场定向控制（FOC）、角度与速度估计、上电调试，最后计算真实执行器的转矩上限和电流环带宽怎样限制一个平衡系统。结论都给出推导，练习附答案。

内容的取舍参考了 Texas Instruments 的 Motor Control Training Series（Dave Wilson）和 C2000 系列的 PMSM 应用报告，原始链接见[附录 A](#附录a)。文字、推导和图都是重新写的。

讲义有网页和 PDF 两种形式，内容相同。网页版的图可以拖动滑块，曲线由浏览器现场求解模型得到。PDF 版的图固定在一组代表参数，练习答案已展开，每张图下有对应的在线链接。

**需要的前置知识。** 下面几条直接使用，不再证明。推导在[《传统控制理论讲义》](../classical-control/index.html)的对应章节。

| 用到的结论 | 出处 |
|---|---|
| 传递函数；极点实部决定衰减，虚部决定振荡 | [第 1 章](../classical-control/index.html#ch1) |
| 标准二阶系统的 $\zeta$、$\omega_n$ 与超调 | [第 2 章](../classical-control/index.html#ch2) |
| 开环 $L(s)$，穿越频率 $\omega_c$，相位裕度 $\mathrm{PM}=180^\circ+\angle L(j\omega_c)$ | [第 5 章](../classical-control/index.html#ch5) |
| 串联形式 PI：$C(s)=K_a(1+K_b/s)$，$K_b$ 是零点位置 | [8.2 节](../classical-control/index.html#ch8) |
| 积分饱和与反算；级联；参考前置滤波 | [8.5、8.6 节](../classical-control/index.html#ch8) |
| 延迟 $\tau_d$ 在 $\omega$ 处带来 $\omega\tau_d$ 的滞后；数字控制总延迟约 $1.5T$ | [9.3 节](../classical-control/index.html#ch9) |

全文使用同一台电机，参数是为了计算方便选定的示例值：

| 量 | 符号 | 数值 |
|---|---|---|
| 相电阻、相电感 | $R,\ L$ | $0.4\ \Omega,\ 0.6\ \mathrm{mH}$ |
| 极对数、永磁磁链 | $p,\ \lambda$ | $4,\ 0.01\ \mathrm{Wb}$ |
| 转矩常数 | $K_t=\frac32p\lambda$ | $0.06\ \mathrm{N\,m/A}$ |
| 转动惯量 | $J$ | $2\times10^{-4}\ \mathrm{kg\,m^2}$ |
| 母线电压、控制频率 | $V_{dc},\ f_s$ | $24\ \mathrm V,\ 10\ \mathrm{kHz}$ |

第 1 到 4 章用直流电机讲清楚电流环和速度环，第 5、6 章证明永磁同步电机经过坐标变换后满足同样的方程，前面的设计原样适用。

## 1 直流电机模型

### 1.1 两个方程

外加电压等于电阻压降、电感压降与反电动势之和；转矩之和等于惯量乘角加速度：

$$
\begin{aligned}
v &= R\,i + L\,\frac{di}{dt} + K_e\,\omega,\\
J\,\frac{d\omega}{dt} &= K_t\, i - B\,\omega - T_L .
\end{aligned}\tag{1.1}
$$

两个耦合项来自同一个物理现象。长 $\ell$ 的导体在磁场 $\mathcal B$ 中受力 $\mathcal B\ell i$，以速度 $u$ 运动时产生电动势 $\mathcal B\ell u$。因此转矩常数和反电动势常数由同样的磁场和几何决定。能量守恒给出同一结论：被反电动势吸收的电功率 $K_e\omega i$ 等于机械功率 $K_ti\,\omega$，所以在国际单位制下 $K_e=K_t$。

**控制电流就是控制转矩。** 这是电机控制采用级联结构的根本原因。

### 1.2 稳态：转矩与转速的关系

令导数为零并忽略摩擦：

$$
\omega=\frac{v}{K_e}-\frac{R}{K_tK_e}\,T_L .\tag{1.2}
$$

电压决定空载转速，负载使转速线性下降，斜率正比于电阻。堵转时电流为 $v/R$，示例电机在 $24\ \mathrm V$ 下是 $60\ \mathrm A$，远超通常允许的持续电流，所以限流是必需的。

输出转矩要付出铜耗。直流电机的铜耗为 $i^2R=\frac{T^2}{K_t^2/R}$，它与转速无关：**堵住不动、只出力，同样发热。** 平衡机器人静止站立时若存在持续偏置转矩，电机会一直发热而不做功。

### 1.3 动态：两个时间常数

取 $B=0$，电压到转速的传递函数分母给出

$$
s^2+\frac{1}{\tau_e}s+\frac{1}{\tau_e\tau_m}=0,\qquad \tau_e=\frac LR,\quad \tau_m=\frac{JR}{K_tK_e}.\tag{1.3}
$$

示例电机 $\tau_e=1.5\ \mathrm{ms}$，$\tau_m\approx22.2\ \mathrm{ms}$。若 $\tau_m\gg\tau_e$，电流的变化远快于转速，可以先单独设计电流环，把转速当作常数。装上小惯量负载后若 $\tau_m<4\tau_e$，两个极点变成共轭复数，这个近似就不再成立，需要反电动势前馈（3.3 节）。

:::fig motor 图 1.1　12 V 电压阶跃下的开环响应。注意启动电流的峰值：没有电流环时，它只由电阻和电感限制。

### 1.4 参数怎样测

第 3、4 章的增益全部由 $R,L,K_t,J$ 算出，所以先要测参数。

| 参数 | 方法 |
|---|---|
| $R$ | 转子锁住，加两个不同的直流电压，$R=\Delta v/\Delta i$。取差值可以消除死区和管压降造成的偏移 |
| $L$ | 转子锁住，加短电压脉冲，在 $t\ll\tau_e$ 内 $L\approx v\,\Delta t/\Delta i$ |
| $K_e$ 或 $\lambda$ | 用外力匀速拖动，测开路电压。三相电机的线电压峰值 $\hat V_{ll}=\sqrt3\,\omega_e\lambda$ |
| 摩擦 | 闭速度环匀速运行，$K_ti$ 就是该转速下的摩擦转矩 |
| $J$ | 加恒定电流，记录加速度，$J=(K_ti-T_{\text{f}})/\dot\omega$ |

星形接法的三相电机，在两个端子之间测得的是 $2R$ 和 $2L$（表贴式）。电阻随温度上升，铜在 $100^\circ\mathrm C$ 时比 $20^\circ\mathrm C$ 时高约 $31\%$。

### 练习

**1.1** 示例直流电机在 $12\ \mathrm V$ 下带 $0.3\ \mathrm{N\,m}$ 恒定负载，求稳态转速、电流和效率。

:::ans
$i=0.3/0.06=5\ \mathrm A$，$\omega=(12-5\times0.4)/0.06=166.7\ \mathrm{rad/s}$。输入 $60\ \mathrm W$，输出 $50\ \mathrm W$，效率 $83\%$，损失的 $10\ \mathrm W$ 是铜耗。
:::

**1.2** 某三相电机以 $1000\ \mathrm{rpm}$ 拖动，线电压峰值为 $7.26\ \mathrm V$，极对数 $4$。求 $\lambda$ 和 $K_t$。

:::ans
$\omega_e=4\times104.7=418.9\ \mathrm{rad/s}$，$\lambda=\frac{7.26}{\sqrt3\times418.9}=0.0100\ \mathrm{Wb}$，$K_t=\frac32\times4\times0.01=0.06\ \mathrm{N\,m/A}$。
:::

## 2 功率级与采样

### 2.1 PWM 的平均模型

微控制器不能直接输出电压，只能让桥臂在 $0$ 和 $V_{dc}$ 之间切换。周期 $T_{pwm}$ 内导通时间占比为 $D$ 时，平均电压 $\bar v=DV_{dc}$。只要 $T_{pwm}\ll\tau_e$，电感把开关频率分量滤掉，绕组感受到的就是平均值。后面各章的 $v$ 都指这个平均电压。

### 2.2 电流纹波

设稳态下平均电流不变，忽略一个周期内 $Ri$ 的变化。导通时电感电压为 $V_{dc}-\bar v=(1-D)V_{dc}$，持续 $DT_{pwm}$，所以峰峰值

$$
\Delta i=\frac{V_{dc}\,D(1-D)}{L\,f_{pwm}} .\tag{2.1}
$$

$D=0.5$ 时最大。示例电机在 $20\ \mathrm{kHz}$ 下为 $0.5\ \mathrm A$，在 $10\ \mathrm{kHz}$ 下为 $1\ \mathrm A$。小电感电机的纹波可能超过工作电流，只能提高开关频率或外加电感。

（这里是单个桥臂对固定电位的情形。三相桥的纹波还取决于另外两相的占空比，量级相同。）

### 2.3 在哪个时刻采样

纹波是分段线性的。中心对齐 PWM 的导通区间关于周期中点对称，电流在导通区间的中点恰好等于周期平均值，在关断区间的中点也是。**在 PWM 计数器的峰值或谷值触发 ADC，不需要滤波就能得到平均电流。** 偏离这个时刻，误差以 $\frac{V_{dc}(1-D)}{L}$ 的斜率增长。占空比不太极端时，这两个时刻离开关沿也最远，避开了开关噪声。

:::fig pwm 图 2.1　中心对齐 PWM 下的电感电流。实心点是采样值，虚线是真实平均电流。移动采样时刻，观察误差。

若用低通滤波器去除纹波，滤波器的滞后会直接占用电流环的相位裕度，所以应当优先采用同步采样。

### 2.4 死区与延迟

上下管不能同时导通，切换时需插入死区 $t_d$。死区内的电压由电流方向决定，每个周期造成约

$$
\Delta v\approx-\,\frac{t_d}{T_{pwm}}\,V_{dc}\,\mathrm{sign}(i)\tag{2.2}
$$

的误差。$t_d=0.5\ \mu\mathrm s$、$20\ \mathrm{kHz}$、$24\ \mathrm V$ 时为 $0.24\ \mathrm V$，在示例电机上相当于 $0.6\ \mathrm A$。它在电流过零时跳变，产生低速抖动。电流环的积分能补偿缓慢变化的部分，过零处则需按电流方向前馈补偿。

延迟方面，中点采样、计算、下一周期装载占空比，共一拍；PWM 保持再加半拍。总延迟 $\tau_d\approx1.5T$，$T=1/f_s=100\ \mu\mathrm s$ 时为 $150\ \mu\mathrm s$。

### 练习

**2.1** 要求 $V_{dc}=24\ \mathrm V$、$L=0.1\ \mathrm{mH}$ 的电机纹波峰峰值不超过 $1\ \mathrm A$，开关频率至少多少？

:::ans
最坏情况 $D=0.5$：$f\ge\frac{24\times0.25}{10^{-4}\times1}=60\ \mathrm{kHz}$。
:::

## 3 电流环

### 3.1 结构

位置、速度、电流三个回路嵌套，内环快，外环慢：

:::diagram cascade

内环把电气动态变成近似的单位增益，外环只需处理机械部分。每个中间量都有给定值，限流、限速只需对给定限幅。

### 3.2 由参数直接算增益

把 $K_e\omega$ 看成缓变扰动，电流环的对象是 $\frac{1}{Ls+R}$。令 PI 的零点抵消电气极点，$K_b=R/L$，开环变为 $L(s)=\frac{K_a}{Ls}$，闭环是一阶系统：

$$
K_a=L\,\omega_{cc},\qquad K_b=\frac RL,\qquad \frac{I}{I^*}=\frac{\omega_{cc}}{s+\omega_{cc}}.\tag{3.1}
$$

只剩一个设计参数，即期望带宽 $\omega_{cc}$。

**带宽上限。** 计入 $1.5T$ 延迟，穿越频率处的相位为 $-90^\circ-1.5T\omega_{cc}$。要求 $\mathrm{PM}\ge60^\circ$，得

$$
\omega_{cc}\le\frac{\pi/6}{1.5\,T}\quad\Longleftrightarrow\quad f_{cc}\le\frac{f_s}{18}.\tag{3.2}
$$

$10\ \mathrm{kHz}$ 控制频率对应约 $550\ \mathrm{Hz}$。TI 的 InstaSPIN 实验指南建议取控制频率的 $1/20$，与此接近。

**参数不准会怎样。** 增益按估计值 $\hat L$ 计算，实际带宽是 $\omega_{cc}\hat L/L$。电感被高估一倍，带宽翻倍，相位裕度从 $60^\circ$ 掉到 $30^\circ$。大电流下铁心饱和，$L$ 会减小，效果与高估相同，所以要在最大电流下检查稳定性。$\hat R$ 的误差只使零极点不能完全抵消，留下一段缓慢的尾巴，不影响稳定性。

:::fig curloop 图 3.1　10 kHz 数字电流环的 5 A 阶跃，含一拍计算延迟和零阶保持。虚线是没有延迟的理想一阶响应。改变 L 的估计误差，观察振荡。

离散模型可以给出精确的稳定边界。忽略 $R$，$i_{k+1}=i_k+g\,(i^*_{k-1}-i_{k-1})$，$g=T\omega_{cc}\hat L/L$，特征方程 $z^2-z+g=0$。两根之积为 $g$，所以 $g<1$ 时稳定，即 $\omega_{cc}<f_s$（$\mathrm{rad/s}$ 对 $\mathrm{Hz}$），$f_{cc}<f_s/2\pi$。

### 3.3 前馈与电压饱和

反电动势随转速变化，积分器要追着它跑。已知转速时直接加前馈：

$$
v=K_a(i^*-i)+I+\hat K_e\,\omega .\tag{3.3}
$$

没有前馈时，转速以加速度 $\alpha$ 上升，反电动势是斜坡，对象输入端的斜坡扰动在 PI 控制下留下恒定电流误差 $\frac{K_e\alpha}{K_aK_b}$。

输出电压受母线限制，必须对积分器做抗饱和，而且要用**限幅后的实际输出**计算退回量。

```c
// 串联形式 PI，反算抗饱和。Kt 为退回系数，取 0 < T*Kt < 1。
typedef struct { float Ka, Kb, T, Kt, umin, umax, I; } PI;

float pi_step(PI *c, float ref, float meas, float ff) {
    float e  = ref - meas;
    float u  = c->Ka * e + c->I + ff;
    float us = u > c->umax ? c->umax : (u < c->umin ? c->umin : u);
    c->I += c->T * (c->Ka * c->Kb * e + c->Kt * (us - u));
    return us;
}
```

### 练习

**3.1** 计算示例电机 $f_{cc}=500\ \mathrm{Hz}$ 的 $K_a,K_b$，以及 $20\ \mathrm A$ 阶跃瞬间要求的电压。

:::ans
$\omega_{cc}=3142\ \mathrm{rad/s}$，$K_a=1.885\ \mathrm{V/A}$，$K_b=667\ \mathrm{rad/s}$。$20\times1.885=37.7\ \mathrm V$，超过母线电压，大阶跃的上升时间由 $di/dt\le V/L$ 决定。
:::

**3.2** 推导 3.3 节的电流误差 $\frac{K_e\alpha}{K_aK_b}$。

:::ans
扰动 $D(s)=-\frac{K_e\alpha}{s^2}$ 作用在对象输入端，$\frac{I}{D}=\frac{G}{1+GC}$，低频时 $C\to\frac{K_aK_b}{s}$，$\frac ID\to\frac{s}{K_aK_b}$。由终值定理，$i-i^*\to\lim s\cdot\frac{s}{K_aK_b}\cdot\frac{-K_e\alpha}{s^2}=-\frac{K_e\alpha}{K_aK_b}$。
:::

## 4 速度环与位置环

### 4.1 用一个参数确定两个增益

内环近似为 $\frac{1}{\tau s+1}$，$\tau=1/\omega_{cc}$（若有速度滤波，$\tau$ 应加上滤波时间常数）。机械部分是 $\frac Ks$，$K=K_t/J$。速度 PI 写成 $K_c(1+K_d/s)$，$K_d$ 在这里是零点位置（$\mathrm{rad/s}$），与微分增益无关。开环为

$$
L(s)=\frac{K\,K_c\,(s+K_d)}{s^2(\tau s+1)}.\tag{4.1}
$$

低频有双积分，相位为 $-180^\circ$；零点 $K_d$ 抬升相位；极点 $1/\tau$ 又把它拉回 $-180^\circ$。相位 $-180^\circ+\arctan\frac{\omega}{K_d}-\arctan\omega\tau$ 在两个转折频率的几何平均 $\omega=\sqrt{K_d/\tau}$ 处最大。把穿越频率放在这里，就得到给定频率间隔下最大的相位裕度。用 $\delta$ 表示间隔：令 $\omega_{cs}=\delta K_d$，$1/\tau=\delta\,\omega_{cs}$，则

$$
\boxed{\,K_d=\frac{1}{\delta^2\tau},\qquad K_c=\frac{1}{\delta K\tau},\qquad \omega_{cs}=\frac{1}{\delta\tau}\,}\tag{4.2}
$$

这是“对称最优”整定法的参数化形式。$K_c$ 由 $|L(j\omega_{cs})|=1$ 得到：$|j\omega_{cs}+K_d|=\omega_{cs}\sqrt{1+\delta^{-2}}$ 与 $|1+j\omega_{cs}\tau|=\sqrt{1+\delta^{-2}}$ 恰好约去，剩下 $KK_c/\omega_{cs}=1$。相位裕度为

$$
\mathrm{PM}=\arctan\delta-\arctan\frac1\delta .\tag{4.3}
$$

**闭环极点有闭式解。** 令 $x=\tau s$，特征方程 $\tau s^3+s^2+KK_cs+KK_cK_d=0$ 变为

$$
x^3+x^2+\frac{x}{\delta}+\frac{1}{\delta^3}=\Big(x+\frac1\delta\Big)\Big(x^2+\big(1-\tfrac1\delta\big)x+\frac{1}{\delta^2}\Big)=0.\tag{4.4}
$$

一个实极点在 $-\omega_{cs}$，另一对的自然频率也是 $\omega_{cs}$，阻尼比为

$$
\zeta=\frac{\delta-1}{2}.\tag{4.5}
$$

| $\delta$ | $\zeta$ | PM | $\omega_{cs}\tau$ | 说明 |
|---|---|---|---|---|
| $1$ | $0$ | $0^\circ$ | $1$ | 临界，等幅振荡 |
| $2$ | $0.5$ | $36.9^\circ$ | $0.5$ | 经典“对称最优” |
| $3$ | $1$ | $53.1^\circ$ | $0.333$ | 三重实极点 |
| $4$ | $1.5$ | $61.9^\circ$ | $0.25$ | 更稳，更慢 |

**超调从哪里来。** $\delta=3$ 时所有极点都是实数，参考阶跃仍有约 $25\%$ 的超调，原因是闭环保留了零点 $-K_d$。在参考端加低通滤波 $\frac{K_d}{s+K_d}$ 正好抵消它，扰动响应不受影响。

### 4.2 负载扰动

负载转矩从 $\frac{1}{Js}$ 的输入端进入。没有积分时，恒定负载造成稳态误差 $\frac{T_L}{K_tK_c}$；加上积分后误差趋于零。负载阶跃后的最大掉速大致与 $K_c$ 成反比，恢复时间由 $1/K_d$ 决定。提高抗扰能力的唯一途径是提高 $\omega_{cs}$，而它被 $\tau$ 限制，所以速度测量的延迟和电流环带宽是硬约束。

### 4.3 数值例子

$f_{cc}=500\ \mathrm{Hz}$，$\delta=4$：

$$
\begin{aligned}
\omega_{cc}&=3142\ \mathrm{rad/s}, & K_a&=L\,\omega_{cc}=1.885\ \mathrm{V/A}, & K_b&=667\ \mathrm{rad/s},\\
K&=K_t/J=300, & K_c&=\tfrac{3142}{4\times300}=2.62\ \mathrm{A\,s/rad}, & K_d&=\tfrac{3142}{16}=196\ \mathrm{rad/s}.
\end{aligned}
$$

速度环带宽 $\omega_{cs}=785\ \mathrm{rad/s}$，即 $125\ \mathrm{Hz}$。$50\ \mathrm{rad/s}$ 的阶跃要求 $131\ \mathrm{A}$，远超驱动能力，所以大信号响应由电流限幅决定，抗饱和必不可少。线性设计只描述不饱和时的行为。

:::fig cascade 图 4.1　速度环加电流环的仿真，母线电压限幅 24 V。t = 0 速度阶跃 50 rad/s，t = 40 ms 加 0.3 N·m 负载。

### 4.4 位置环

速度环整定后，位置对象近似为 $\frac1s\cdot\frac{1}{s/\omega_{cs}+1}$，用比例控制即可：$K_{pos}\le\omega_{cs}/4$ 时闭环 $\zeta\ge1$，没有超调。跟踪轨迹时把轨迹速度作为前馈加到速度给定，否则斜坡输入会产生 $\dot\theta^*/K_{pos}$ 的跟随误差。

### 练习

**4.1** 推导 $\delta=2$ 时的闭环极点。

:::ans
由 (4.4)，$x=-0.5$ 和 $x^2+0.5x+0.25=0$，$x=-0.25\pm j0.433$。即 $\omega_{cs}=0.5/\tau$，$\zeta=0.5$。
:::

**4.2** 速度信号加了 $1\ \mathrm{ms}$ 低通滤波，仍取 $f_{cc}=500\ \mathrm{Hz}$、$\delta=4$，速度环带宽变为多少？

:::ans
$\tau\approx0.318+1=1.318\ \mathrm{ms}$，$\omega_{cs}=1/(4\times1.318\times10^{-3})\approx190\ \mathrm{rad/s}$，约 $30\ \mathrm{Hz}$。速度测量往往才是速度环的瓶颈。
:::

## 5 永磁同步电机与坐标变换

### 5.1 目标

永磁同步电机的三相电流是交流。用 PI 直接跟踪交流给定会有稳态误差，因为积分器只能对常值给出无穷大增益。FOC 换到随转子旋转的坐标系，让交流量变成常值，再套用第 3、4 章的全部结果。

### 5.2 Clarke 变换

三相绕组在空间相差 $120^\circ$，用复数表示合成矢量，

$$
\boldsymbol i_{\alpha\beta}=i_\alpha+ji_\beta=\frac23\big(i_a+e^{j2\pi/3}i_b+e^{j4\pi/3}i_c\big).\tag{5.1}
$$

代入 $i_a+i_b+i_c=0$，得到

$$
i_\alpha=i_a,\qquad i_\beta=\frac{i_b-i_c}{\sqrt3}=\frac{i_a+2i_b}{\sqrt3}.\tag{5.2}
$$

系数 $\frac23$ 使矢量长度等于相电流幅值（等幅值约定）。代价是功率要补系数：$P=v_ai_a+v_bi_b+v_ci_c=\frac32\mathrm{Re}(\boldsymbol v\,\overline{\boldsymbol i})$。三个电流之和为零，所以测两相就够了。

### 5.3 Park 变换

设 $\theta$ 是转子磁链的电角度，$\theta=p\,\theta_m$。转到转子坐标系就是乘以 $e^{-j\theta}$：

$$
\boldsymbol i_{dq}=\boldsymbol i_{\alpha\beta}e^{-j\theta}\iff
\begin{bmatrix}i_d\\i_q\end{bmatrix}=\begin{bmatrix}\cos\theta&\sin\theta\\-\sin\theta&\cos\theta\end{bmatrix}\begin{bmatrix}i_\alpha\\i_\beta\end{bmatrix}.\tag{5.3}
$$

$d$ 轴沿磁链方向，$q$ 轴超前 $90^\circ$。逆变换是转置，即乘以 $e^{j\theta}$。

:::fig foc 图 5.1　同一个电流矢量的三种表示。角度误差不为零时，控制器以为的 dq 轴与真实轴错开，实际转矩下降。

### 5.4 dq 模型

在静止坐标系，电压方程是 $\boldsymbol v=R\boldsymbol i+\frac{d\boldsymbol\psi}{dt}$。表贴式电机的磁链为 $\boldsymbol\psi=L\boldsymbol i+\lambda e^{j\theta}$。代入 $\boldsymbol\psi=\boldsymbol\psi_{dq}e^{j\theta}$ 并求导，乘积法则多出一项 $j\omega_e\boldsymbol\psi_{dq}$，这里 $\omega_e=\dot\theta$：

$$
\boldsymbol v_{dq}=R\,\boldsymbol i_{dq}+\frac{d\boldsymbol\psi_{dq}}{dt}+j\omega_e\boldsymbol\psi_{dq},\qquad \boldsymbol\psi_{dq}=L\,\boldsymbol i_{dq}+\lambda.\tag{5.4}
$$

分开实部和虚部。对凸极电机，两轴电感不同，同样的推导在 $dq$ 系中逐轴进行，得到一般形式：

$$
\begin{aligned}
v_d&=Ri_d+L_d\frac{di_d}{dt}-\omega_eL_qi_q,\\
v_q&=Ri_q+L_q\frac{di_q}{dt}+\omega_e(L_di_d+\lambda).
\end{aligned}\tag{5.5}
$$

每个轴都是一个 $RL$ 电路，加上转速引起的耦合项和反电动势，与 (1.1) 的第一式结构相同。

### 5.5 转矩

把 (5.5) 代入 $P=\frac32(v_di_d+v_qi_q)$。$R$ 项是铜耗，导数项是磁场储能的变化率，剩下的 $\frac32\omega_e\big[\lambda i_q+(L_d-L_q)i_di_q\big]$ 转为机械功率 $T_e\,\omega_m$，其中 $\omega_e=p\,\omega_m$，所以

$$
T_e=\frac32\,p\,\big[\lambda\,i_q+(L_d-L_q)\,i_d\,i_q\big].\tag{5.6}
$$

表贴式电机 $L_d=L_q$，$T_e=K_ti_q$，$K_t=\frac32p\lambda$。此时 $i_d$ 不产生转矩，只增加铜耗 $\frac32R(i_d^2+i_q^2)$，所以通常令 $i_d^*=0$。TI 的资料用总极数 $P$ 表示，写成 $\frac32\frac P2\lambda i_q$，两者相同。

注意等幅值约定下 $q$ 轴反电动势是 $\omega_e\lambda=p\lambda\,\omega_m$，系数为 $0.04$，与 $K_t=0.06$ 相差 $\frac32$。这是功率系数造成的，与 1.1 节的 $K_e=K_t$ 并不矛盾。

### 练习

**5.1** 设 $i_a=I\cos\phi$，$i_b=I\cos(\phi-120^\circ)$，$i_c=I\cos(\phi+120^\circ)$，求 $\boldsymbol i_{\alpha\beta}$ 和 $\boldsymbol i_{dq}$。

:::ans
由 (5.2)，$i_\alpha=I\cos\phi$，$i_\beta=\frac{I}{\sqrt3}\cdot2\sin\phi\sin120^\circ=I\sin\phi$，所以 $\boldsymbol i_{\alpha\beta}=Ie^{j\phi}$，$\boldsymbol i_{dq}=Ie^{j(\phi-\theta)}$。若 $\phi=\theta+90^\circ$，则 $i_d=0,\ i_q=I$。
:::

## 6 FOC 控制器

### 6.1 电流环

两个轴各用一个 (3.1) 的 PI，再用前馈抵消耦合：

$$
\begin{aligned}
v_d&=\mathrm{PI}(i_d^*-i_d)-\omega_eL_qi_q,\\
v_q&=\mathrm{PI}(i_q^*-i_q)+\omega_e(L_di_d+\lambda).
\end{aligned}\tag{6.1}
$$

抵消后每轴只剩 $\frac{1}{Ls+R}$，第 3 章的设计原样适用；机械方程中 $K=K_t/J$，第 4 章也原样适用。不加解耦时，耦合强度与 $\omega_eL/(L\,\omega_{cc})=\omega_e/\omega_{cc}$ 同量级，所以电频率接近电流环带宽时必须解耦。

一个控制周期按顺序是：采样两相电流，Clarke，读取角度，Park，两个 PI，逆 Park，PWM 调制。

:::diagram foc

高速时还要补偿延迟期间转子转过的角度：逆 Park 应使用 $\theta+1.5T\omega_e$。$\omega_e=2000\ \mathrm{rad/s}$、$T=100\ \mu\mathrm s$ 时，这个角度是 $17^\circ$。

### 6.2 角度误差

控制器使用 $\hat\theta=\theta+\epsilon$ 时，实际 $i_q=i_q^*\cos\epsilon$（$i_d^*=0$），还产生 $d$ 轴电流 $-i_q^*\sin\epsilon$。误差 $10^\circ$ 只损失 $1.5\%$ 转矩；超过 $90^\circ$ 转矩反向，速度环变成正反馈而飞车。编码器的机械误差会乘以极对数：$4$ 对极时，$1^\circ$ 机械误差是 $4^\circ$ 电角度。

### 6.3 母线电压的利用

逆变器每相输出在 $[0,V_{dc}]$ 内。相电压直接用正弦调制，幅值最大 $V_{dc}/2$。但电机只感受线电压，三相同时加上同一个偏移不影响它。取偏移

$$
v_0=-\tfrac12\big(\max(v_a,v_b,v_c)+\min(v_a,v_b,v_c)\big),\tag{6.2}
$$

使波形居中。约束变为线电压幅值 $\sqrt3V\le V_{dc}$，即

$$
V\le V_{\max}=\frac{V_{dc}}{\sqrt3},\tag{6.3}
$$

比正弦调制大 $\frac{2}{\sqrt3}-1\approx15.5\%$。这与连续七段式空间矢量调制（SVPWM）得到的占空比相同。

:::fig svpwm 图 6.1　三相桥臂输出（以母线中点为零）。调制度 1 对应相电压幅值 Vdc/2，超过后正弦调制被削顶，零序注入可用到 1.155。

### 6.4 转矩与转速的边界

稳态下 (5.5) 的导数项为零，电压约束 $v_d^2+v_q^2\le V_{\max}^2$ 与电流约束 $i_d^2+i_q^2\le I_{\max}^2$ 共同决定每个转速下的最大转矩。对表贴式电机：

$$
(Ri_d-\omega_eLi_q)^2+(Ri_q+\omega_eLi_d+\omega_e\lambda)^2\le V_{\max}^2 .\tag{6.4}
$$

低速时电流约束起作用，转矩恒为 $K_tI_{\max}$。转速升高后电压约束起作用。令 $i_d<0$ 可使 $\omega_e(Li_d+\lambda)$ 变小，腾出电压，称为**弱磁**，用一部分电流换取更高转速。

:::fig envelope 图 6.2　示例电机的最大电动转矩。实线令 id = 0，虚线对每个转速搜索最优 id ≤ 0。

选电机时应当在这张图上标出工作点，只看“最大转矩”和“最高转速”两个数字是不够的，它们不能同时达到。

### 练习

**6.1** 母线 $24\ \mathrm{V}$，忽略电阻和电感压降，示例电机不弱磁的最高转速是多少？

:::ans
$p\lambda\omega_m\le24/\sqrt3=13.86\ \mathrm V$，$\omega_m\le346\ \mathrm{rad/s}\approx3300\ \mathrm{rpm}$。
:::

**6.2** $\omega_m=200\ \mathrm{rad/s}$、$i_d=0$、$i_q=10\ \mathrm A$，需要多大的相电压幅值？

:::ans
$\omega_e=800$，$v_d=-800\times0.6\times10^{-3}\times10=-4.8\ \mathrm V$，$v_q=4+8=12\ \mathrm V$，幅值 $12.9\ \mathrm V$，接近上限 $13.86\ \mathrm V$。电感压降不可忽略。
:::

## 7 角度与速度估计

### 7.1 编码器的量化

编码器每转 $N$ 个计数，用时间窗 $T_v$ 内的计数差算速度，分辨率是

$$
\Delta\omega=\frac{2\pi}{N\,T_v}.\tag{7.1}
$$

$N=4096$，$T_v=1\ \mathrm{ms}$ 时为 $1.53\ \mathrm{rad/s}$；若以 $10\ \mathrm{kHz}$ 差分，就变成 $15.3\ \mathrm{rad/s}$。乘上 $K_c=2.62$，一个计数的跳变会造成 $40\ \mathrm A$ 的给定跳变。延长 $T_v$ 能降低噪声，但差分得到的是窗口内的平均速度，相当于 $T_v/2$ 的延迟。

### 7.2 锁相环观测器

锁相环让估计角度跟随测量角度，速度作为内部状态得到，不需要微分：

$$
\varepsilon=\theta-\hat\theta,\qquad \dot{\hat\theta}=\hat\omega+k_1\varepsilon,\quad\dot{\hat\omega}=k_2\varepsilon .\tag{7.2}
$$

真实系统满足 $\dot\theta=\omega$，$\dot\omega=\alpha$，相减得误差方程

$$
\ddot\varepsilon+k_1\dot\varepsilon+k_2\varepsilon=\alpha .\tag{7.3}
$$

按标准二阶系统取 $k_1=2\zeta\omega_n$，$k_2=\omega_n^2$。匀速时误差为零。匀加速时 $\varepsilon\to\alpha/\omega_n^2$，由 $\dot{\hat\theta}=\omega$（稳态 $\varepsilon$ 不变）得速度滞后

$$
\omega-\hat\omega=k_1\varepsilon=\frac{2\zeta\alpha}{\omega_n},\tag{7.4}
$$

等效延迟 $2\zeta/\omega_n$。$\omega_n$ 越大滞后越小，通过的量化噪声越多。这段延迟应计入第 4 章的 $\tau$。若已知电流，把 $\hat\alpha=K_ti_q/J$ 加到 $\dot{\hat\omega}$，滞后可以大部分消除，这时它就是一个 Luenberger 观测器。

实现时角度误差要折回 $(-\pi,\pi]$，否则每转一圈会出现一次巨大的跳变。

:::fig pll 图 7.1　由量化的编码器角度估计速度，采样 10 kHz。真实速度先保持 10 rad/s，再加速到 20 rad/s。

### 7.3 没有编码器时

由 (5.4) 在静止坐标系可算出反电动势

$$
\boldsymbol e=\boldsymbol v-R\boldsymbol i-L\frac{d\boldsymbol i}{dt}=j\omega_e\lambda e^{j\theta},\tag{7.5}
$$

它的方向给出 $\theta$。直接微分噪声太大，实际用滑模或 Luenberger 观测器估计 $\boldsymbol e$，再用 (7.2) 的锁相环提取角度，误差信号取 $\varepsilon\propto-\hat e_\alpha\cos\hat\theta-\hat e_\beta\sin\hat\theta=\omega_e\lambda\sin(\theta-\hat\theta)$。

反电动势正比于转速，在零速和极低速时淹没在电阻误差和死区误差里，这类方法因此失效，需要开环启动或高频注入。平衡机器人长期工作在零速附近，应当使用编码器。

### 练习

**7.1** 锁相环取 $\zeta=1$，要求等效延迟不超过 $1\ \mathrm{ms}$，$\omega_n$ 至少多少？

:::ans
$2\zeta/\omega_n\le10^{-3}$，$\omega_n\ge2000\ \mathrm{rad/s}$，约 $318\ \mathrm{Hz}$。
:::

**7.2** 验证 7.3 节的误差信号。

:::ans
$\boldsymbol e=j\omega_e\lambda e^{j\theta}$，即 $e_\alpha=-\omega_e\lambda\sin\theta$，$e_\beta=\omega_e\lambda\cos\theta$。代入得 $\omega_e\lambda(\sin\theta\cos\hat\theta-\cos\theta\sin\hat\theta)=\omega_e\lambda\sin(\theta-\hat\theta)$。注意它的增益随转速变化，转速反向时变号，通常要除以 $|\hat{\boldsymbol e}|$ 并处理符号。
:::

## 8 上电调试

TI 的 PMSM 应用报告把系统分成逐级验证的若干步，每一步只新增一个未验证的部分。按同样的思路：

1. **不接电机。** 用软件生成的角度检查逆 Park 和 PWM 波形，确认死区和三相顺序。
2. **接电机，开环旋转。** 使用限流电源。给定小的 $v_d$ 和缓慢增加的角度，检查电流采样的符号、零偏和 Clarke 输出：$i_\alpha,i_\beta$ 应当是幅值相等、相差 $90^\circ$ 的正弦。
3. **编码器定零。** 保持 $\theta=0$、施加恒定 $i_d$，转子会对齐到 $d$ 轴，此时的编码器读数就是零位偏移。再使 $\theta$ 缓慢增加，确认编码器读数同向增加，否则交换两相或改变方向符号。
4. **闭合 $d,q$ 电流环。** 用 (3.1) 的增益，先在 $d$ 轴做小阶跃（不产生转矩），对照图 3.1 检查上升时间和超调。
5. **给定小的 $i_q$。** 确认正 $i_q$ 产生正转速。若转子锁在某处不转或反转，回到第 3 步。
6. **闭合速度环。** 用 (4.2) 的增益，$\delta$ 从大到小，并检查电流限幅和积分退回是否生效。

| 现象 | 先查 |
|---|---|
| 一闭速度环就飞车 | 角度零位、相序、编码器方向（6.2 节） |
| 电流环高频啸叫 | $f_{cc}$ 过高，或电感被高估（3.2 节） |
| 转矩每电周期波动一次 | 电流采样零偏 |
| 转矩每电周期波动两次 | 两相电流采样增益不一致 |
| 每电周期波动六次，低速明显 | 死区（2.4 节） |
| 高速时电流失控 | 电压饱和，或未补偿延迟角度（6.1、6.4 节） |

零偏和增益误差的次数可以直接验证：静止坐标系中的常值误差乘以 $e^{-j\theta}$，在 $dq$ 系中以 $\omega_e$ 旋转；增益不一致使 $\boldsymbol i_{\alpha\beta}$ 含有反向旋转的分量 $e^{-j\theta}$，再乘 $e^{-j\theta}$ 得到 $2\omega_e$。

## 9 作为平衡系统的执行器

控制理论讲义[第 10 章](../classical-control/index.html#ch10)设计了动量轮平衡控制器，假设电机能立即给出任意转矩。这一章把真实电机放进去。模型是

$$
I_b\ddot\theta=mgl\sin\theta-\tau,\qquad I_w\dot\Omega=\tau,\tag{9.1}
$$

$\theta$ 是倾角，$\Omega$ 是轮子的绝对角速度，$\tau$ 是电机转矩。记 $a=mgl/I_b$，不稳定极点 $P=\sqrt a$（大写，以免与极对数混淆），$\rho=I_b/I_w$。

数值取 $m=1\ \mathrm{kg}$，$l=0.1\ \mathrm m$，$I_b=0.01\ \mathrm{kg\,m^2}$，$I_w=5\times10^{-4}\ \mathrm{kg\,m^2}$（含转子），所以 $mgl=0.981\ \mathrm{N\,m}$，$a=98.1$，$P=9.9\ \mathrm{rad/s}$，$\rho=20$。

### 9.1 转矩上限决定能救回多大的倾角

:::box 命题 9.1
对线性化的 (9.1)，$|\tau|\le\tau_{\max}$。令 $q=\theta+\dot\theta/P$。当且仅当 $|q(0)|<\tau_{\max}/(mgl)$ 时，存在使 $\theta,\dot\theta$ 收敛到零的控制。

**证明。** 直接求导，$\dot q=\dot\theta+\frac{1}{P}\big(a\theta-\frac{\tau}{I_b}\big)=P\,q-\frac{\tau}{PI_b}$。若 $q(0)\ge\frac{\tau_{\max}}{P^2I_b}=\frac{\tau_{\max}}{mgl}$，则无论 $\tau$ 取何允许值都有 $\dot q\ge0$，$q$ 不能回到零。反之，取 $\tau=\tau_{\max}\,\mathrm{sign}(q)$ 可在有限时间内使 $q=0$，此后取 $\tau=0$ 使 $q$ 保持为零，$\dot\theta=-P\theta$，$\theta$ 指数收敛。$\square$
:::

静止释放时 $q(0)=\theta_0$，条件就是重力矩小于电机最大转矩。示例电机限流 $5\ \mathrm A$，$\tau_{\max}=0.3\ \mathrm{N\,m}$，线性模型给出 $17.5^\circ$。这是任何控制器都不能超过的上限，实际控制器会更小。

### 9.2 转速上限决定能吸收多少扰动

电机转矩随转速下降（6.4 节），轮子转到极限后就不能再向该方向出力。

:::box 命题 9.2
在同样的线性模型下，任何使 $\theta,\dot\theta$ 保持有界的控制，轮速变化的峰值满足

$$
\sup_t|\Omega(t)-\Omega(0)|\ \ge\ \rho\,P\,|q(0)| .\tag{9.2}
$$

**证明。** 由 $\dot q=Pq-\frac{\tau}{PI_b}$ 且 $q$ 有界，两边乘 $e^{-Pt}$ 并从 $0$ 积分到 $\infty$，得 $\int_0^\infty\tau e^{-Pt}dt=PI_b\,q(0)$。令 $H(t)=\int_0^t\tau=I_w(\Omega(t)-\Omega(0))$，分部积分，左边等于 $P\int_0^\infty He^{-Pt}dt$，其绝对值不超过 $\sup|H|$。所以 $I_w\sup|\Omega-\Omega(0)|\ge PI_b|q(0)|$。$\square$
:::

从 $10^\circ$ 静止释放，轮速至少变化 $20\times9.9\times0.1745=34.6\ \mathrm{rad/s}$，与控制算法无关。若轮子因传感器零偏已经带着 $300\ \mathrm{rad/s}$ 在转，剩余的转速范围和该转速下的转矩都很小。所以轮速反馈（控制理论讲义 10.4 节）在工程上也是必需的，它把轮速拉回零附近，留出余量。增大 $I_w$ 可以减小所需的轮速。

### 9.3 电流环带宽够用就行

电流环近似为 $\frac{1}{s/\omega_{cc}+1}$，在角度环穿越频率 $\omega_c$ 处的滞后是 $\arctan(\omega_c/\omega_{cc})$。平衡环的 $\omega_c$ 通常只有 $20$ 到 $50\ \mathrm{rad/s}$，即使 $f_{cc}=100\ \mathrm{Hz}$，在 $\omega_c=30$ 处也只损失 $2.7^\circ$。所以：

- 电流环做到几百赫兹就足够，再快对平衡没有可见的好处。
- 传感器滤波和通信延迟更值得优化。$5\ \mathrm{ms}$ 延迟在同一频率损失 $8.6^\circ$。
- 没有电流环、直接给电压时，$i=(v-K_e\omega)/R$，反电动势使转矩随轮速下降，等效于在轮上加了阻尼 $K_tK_e/R$，控制器必须把它计入模型。

### 9.4 摩擦

轴承的 Coulomb 摩擦 $\tau_f$ 总与轮子的转向相反，轮子实际得到的转矩是 $\tau-\tau_f\,\mathrm{sign}(\Omega)$。平衡时净转矩为零、$\theta=0$，所以电机必须恰好输出 $\tau_f\,\mathrm{sign}(\Omega)$。采用轮速反馈时，指令在平衡点为 $\tau=I_bk_w\Omega$，解出

$$
\Omega=\pm\frac{\tau_f}{I_b\,k_w} .\tag{9.3}
$$

也就是说系统不会停在零轮速，而是停在两个对称的恒定轮速之一。图 9.1 中 $k_w=w/\rho=0.23\ \mathrm{s^{-1}}$，$\tau_f=20\ \mathrm{mN\,m}$ 时为 $8.7\ \mathrm{rad/s}$，可以拖动滑块验证。实际轴承的静摩擦大于动摩擦，轮速过零时会先粘住再突然滑动，表现为机体的小幅抖动。处理办法是按转向前馈 $\tau_f\,\mathrm{sign}(\Omega)$，或有意让轮子保持小的恒定转速，避开过零点。减速器会同时放大摩擦并引入间隙，所以这类系统多用直驱电机。

:::fig actuator 图 9.1　把示例电机放进平衡系统，转矩受电流、母线电压和轮速限制。控制器增益沿用控制理论讲义 (10.6) 的数值。

### 9.5 设计顺序

1. 由机械参数算 $P$ 和 $mgl$。
2. 由要承受的最大倾角定 $\tau_{\max}$，由 (9.2) 定轮速范围，在图 6.2 上检查电机能否同时满足，并留一倍以上余量。
3. 电流环按 (3.1) 整定，$f_{cc}$ 取几百赫兹。
4. 把实测的总延迟代入控制理论讲义 7.3 节的条件，再设计角度环和轮速环。

强化学习策略也受命题 9.1 和 9.2 约束：两条命题对任意控制律成立，包括非线性和带记忆的策略（在线性化模型有效的范围内）。训练前先用它们确定初始倾角的随机化范围，可以避免奖励里混入物理上不可能完成的任务。

### 练习

**9.1** 上述系统要能从 $15^\circ$ 静止释放救回，留一倍转矩余量，需要多大的 $i_q$？

:::ans
$\tau=0.981\times0.262=0.257\ \mathrm{N\,m}$，两倍为 $0.514\ \mathrm{N\,m}$，$i_q=8.6\ \mathrm A$。
:::

**9.2** 直立静止时受到一次侧向冲击，$\dot\theta(0)=1\ \mathrm{rad/s}$。用命题 9.1 和 9.2 判断 $5\ \mathrm A$ 限流能否恢复，轮速至少变化多少？

:::ans
$q(0)=\dot\theta/P=0.101\ \mathrm{rad}$，小于 $0.3/0.981=0.306$，可以恢复。$\Delta\Omega\ge\rho Pq(0)=\rho\,\dot\theta(0)=20\ \mathrm{rad/s}$，即轮子至少要吸收冲击带来的全部角动量。
:::

## 附录 A　TI 资料与章节对照 {#附录a}

| TI 资料 | 作者 | 对应章节 |
|---|---|---|
| [Motor Control Training Series: Intro to FOC](https://e2echina.ti.com/cfs-file/__key/communityserver-discussions-components-files/56/IS_5F00_Workshop_5F00_1_5F002D005F00_Intro_5F00_to_5F00_FOC.pdf)（2013） | Dave Wilson | 5、6 |
| [Motor Control Compendium](https://www.logosfoundation.org/instrum_gwr/shak/TI_MotorControlCompendium_2010.pdf)（第三方镜像） | Dave Wilson | 1 至 7 |
| [Teaching Your PI Controller to Behave, Part I](https://www.ti.com/lit/pdf/ssztcg3)、[Part II](https://ti.com/document-viewer/lit/html/SSZTCG4)（2015） | Dave Wilson | 3、4 |
| [InstaSPIN Labs](https://e2e.ti.com/cfs-file/__key/communityserver-discussions-components-files/171/8715.instaspin_5F00_labs.pdf)（Lab 5a 电流环整定，Lab 5b 速度环整定） | TI | 3、4 |
| [Sensorless FOC of PMSM, SPRABQ3](https://ti.com/lit/SPRABQ3)（2013） | Bilal Akin, Manish Bhardwaj | 5 至 8 |
| [Sensored FOC of PMSM, SPRABZ0](https://ti.com/lit/pdf/sprabz0)（2016，2021 修订） | TI | 5、6、8 |
| [Digital Motor Control Methodology, SLMY001](https://ti.com/lit/pdf/slmy001)（2010） | Bilal Akin, Chris Clearman | 概览 |

通用控制理论的 TI 资料列在[控制理论讲义的附录](../classical-control/index.html#附录a)里。

## 附录 B　常用数字 {#附录b}

| 结论 | 条件 | 出处 |
|---|---|---|
| 纹波 $\Delta i=V_{dc}D(1-D)/(Lf_{pwm})$ | 单桥臂 | (2.1) |
| $K_a=L\omega_{cc}$，$K_b=R/L$ | 电流环 | (3.1) |
| $f_{cc}\le f_s/18$ | PM $\ge60^\circ$，延迟 $1.5T$ | (3.2) |
| $\zeta=(\delta-1)/2$ | 速度环，(4.2) 整定 | (4.5) |
| $T_e=\frac32p\lambda i_q$ | 表贴式，等幅值变换 | (5.6) |
| 相电压上限 $V_{dc}/\sqrt3$ | 零序注入或 SVPWM | (6.3) |
| 锁相环等效延迟 $2\zeta/\omega_n$ | 匀加速 | (7.4) |
| 可救回倾角 $<\tau_{\max}/(mgl)$ | 静止释放，线性模型 | 命题 9.1 |
