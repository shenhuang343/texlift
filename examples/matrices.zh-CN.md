# 向量旋转

把向量逆时针旋转 $\theta$，
对应的矩阵为

$$
R_\theta =
\begin{pmatrix}
 \cos\theta & -\sin\theta \\
 \sin\theta &  \cos\theta
\end{pmatrix}
$$

逆时针旋转九十度时，
第一个基向量变为第二个基向量。

\[
\begin{pmatrix}0&-1\\1&0\end{pmatrix}
\begin{pmatrix}1\\0\end{pmatrix}
= \begin{pmatrix}0\\1\end{pmatrix}
\]

行列式为 $\det R_\theta = 1$。
